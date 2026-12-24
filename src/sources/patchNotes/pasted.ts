import { createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { getDb } from "../../db/database";
import { queueNewsJobs, upsertSummaryJob, WAITING_ANNOUNCE_DAYS } from "../../db/patchSummaryQueries";
import { ensurePendingReview, insertSourceSnapshot } from "../../db/sourceQueries";
import type { PastePatchRequest, PastePatchResponse } from "../../lib/patchesContract";
import { PASTED_THREAD_BASE, PATCH_SOURCE_ID } from "./contracts";
import { patchSummaryInputSha256 } from "./summaryInput";
import { PATCH_SUMMARY_REQUEST_CAPS } from "./summaryContract";

/*
 * Owner-pasted official notes, stored as an ordinary official patch so the existing summary, price
 * impact and patch:review steps apply unchanged. The text is untrusted: it is stored as plain text,
 * and reaches the model only as the delimited data block the Coach already builds for forum text.
 */

const PARSER = { name: "owner-paste", version: "1", policy: "pasted-text:v1" } as const;
const BULLET = /^\s*(?:[•●▪◦*-]|\d+[.)])\s+/;
const DAY_MS = 86_400_000;

/** One change line per non-empty text line, bullet markers removed. */
export function pastedLines(text: string): string[] {
  const lines = text.split(/\r?\n/).map((line) => line.replace(BULLET, "").trim()).filter((line) => line.length > 0);
  if (lines.length > PATCH_SUMMARY_REQUEST_CAPS.listItems) {
    throw new PasteError(`the text has ${lines.length} lines; the limit is ${PATCH_SUMMARY_REQUEST_CAPS.listItems}`);
  }
  return lines;
}

export class PasteError extends Error {}

/**
 * Pasted rows sort above every forum thread and, among themselves, by publication day, so notes
 * backfilled later do not read as the newest patch.
 */
function sourceOrderOf(threadId: number, publishedAt: string): number {
  return PASTED_THREAD_BASE + Math.floor(Date.parse(publishedAt) / DAY_MS) * 1_000 + (threadId - PASTED_THREAD_BASE);
}

function publishedAtOf(publishedOn: string | undefined, stored: string | null | undefined, now: Date): string {
  if (publishedOn === undefined) return stored ?? now.toISOString();
  // noon UTC reads as the same calendar day in every player's time zone that matters
  return publishedOn >= now.toISOString().slice(0, 10) ? now.toISOString() : `${publishedOn}T12:00:00.000Z`;
}

/** The thread id of this version's earlier paste, else the next free id of the pasted range. */
function threadIdFor(version: string, db: Database.Database): { threadId: number; updated: boolean } {
  const same = db.prepare(
    "SELECT thread_id AS threadId FROM official_patch WHERE thread_id >= ? AND lower(version_text) = lower(?)",
  ).get(PASTED_THREAD_BASE, version) as { threadId: number } | undefined;
  if (same) return { threadId: same.threadId, updated: true };
  const last = db.prepare("SELECT MAX(thread_id) AS id FROM official_patch WHERE thread_id >= ?")
    .get(PASTED_THREAD_BASE) as { id: number | null };
  return { threadId: (last.id ?? PASTED_THREAD_BASE) + 1, updated: false };
}

function snapshotOf(threadId: number, input: PastePatchRequest, nowIso: string, db: Database.Database): number {
  return insertSourceSnapshot({
    sourceId: PATCH_SOURCE_ID,
    kind: "thread",
    externalId: String(threadId),
    sourceUrl: input.link,
    statusCode: 200,
    etag: null,
    lastModified: null,
    sha256: createHash("sha256").update(input.text).digest("hex"),
    artifactPath: "pasted:official_patch.body_text",
    bytes: Buffer.byteLength(input.text),
    valid: true,
    parseError: null,
    parserName: PARSER.name,
    parserVersion: PARSER.version,
    validationPolicy: PARSER.policy,
    retrievedAt: nowIso,
  }, db);
}

const UPSERT_SQL = `
  INSERT INTO official_patch (thread_id, source_id, source_order, title, version_text, published_at,
    published_text, source_url, index_snapshot_id, body_snapshot_id, body_valid, headings_json,
    list_items_json, body_text)
  VALUES (@threadId, '${PATCH_SOURCE_ID}', @sourceOrder, @title, @version, @publishedAt, @publishedText,
    @link, @snapshotId, @snapshotId, 1, '[]', @listItems, @text)
  ON CONFLICT(thread_id) DO UPDATE SET source_url = excluded.source_url,
    source_order = excluded.source_order, published_at = excluded.published_at,
    published_text = excluded.published_text,
    body_snapshot_id = excluded.body_snapshot_id, list_items_json = excluded.list_items_json,
    body_text = excluded.body_text, updated_at = CURRENT_TIMESTAMP
`;

/**
 * Pasting the same version again replaces its text: a changed text is summarized again and reopens
 * the review, an identical one changes nothing. Only a first paste of recent notes announces: a
 * backfill of an old patch is not news.
 */
export function storePastedPatch(
  input: PastePatchRequest,
  db: Database.Database = getDb(),
  now: Date = new Date(),
): PastePatchResponse {
  const listItems = pastedLines(input.text);
  const title = `Patch notes ${input.version}`;
  return db.transaction(() => {
    const { threadId, updated } = threadIdFor(input.version, db);
    const before = db.prepare("SELECT body_text AS text, published_at AS publishedAt FROM official_patch WHERE thread_id = ?")
      .get(threadId) as { text: string | null; publishedAt: string | null } | undefined;
    const publishedAt = publishedAtOf(input.publishedOn, before?.publishedAt, now);
    const snapshotId = snapshotOf(threadId, input, now.toISOString(), db);
    db.prepare(UPSERT_SQL).run({
      threadId,
      title,
      version: input.version,
      sourceOrder: sourceOrderOf(threadId, publishedAt),
      publishedAt,
      publishedText: publishedAt.slice(0, 10),
      link: input.link,
      snapshotId,
      listItems: JSON.stringify(listItems),
      text: input.text,
    });
    const recent = now.getTime() - Date.parse(publishedAt) <= WAITING_ANNOUNCE_DAYS * DAY_MS;
    if (!updated && recent) queueNewsJobs([threadId], db);
    if (before?.text !== input.text) ensurePendingReview(threadId, db);
    upsertSummaryJob(threadId, patchSummaryInputSha256(title, [], listItems), db);
    return { threadId, updated };
  })();
}
