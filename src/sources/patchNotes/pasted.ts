import type Database from "better-sqlite3";
import { getDb } from "../../db/database";
import { WAITING_ANNOUNCE_DAYS } from "../../db/patchSummaryQueries";
import type { PastePatchRequest, PastePatchResponse } from "../../lib/patchesContract";
import { PATCH_SOURCE_ID } from "./contracts";
import { notesTarget, setAnnounce, versionRows, writeNotes } from "./notesStore";
import { PATCH_SUMMARY_REQUEST_CAPS } from "./summaryContract";

/* Owner-pasted official notes. They win over the poe2db mirror's text for the same version. */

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

function publishedAtOf(publishedOn: string | undefined, stored: string | null | undefined, now: Date): string {
  if (publishedOn === undefined) return stored ?? now.toISOString();
  // noon UTC reads as the same calendar day in every player's time zone that matters
  return publishedOn >= now.toISOString().slice(0, 10) ? now.toISOString() : `${publishedOn}T12:00:00.000Z`;
}

/**
 * Pasting the same version again replaces its text: a changed text is summarized again and reopens
 * the review, an identical one changes nothing. Only a first text of recent notes announces: a
 * backfill of an old patch is not news.
 */
export function storePastedPatch(
  input: PastePatchRequest,
  db: Database.Database = getDb(),
  now: Date = new Date(),
): PastePatchResponse {
  const listItems = pastedLines(input.text);
  return db.transaction(() => {
    const target = notesTarget(versionRows(input.version, db));
    const stored = target === null ? undefined : db.prepare("SELECT published_at AS publishedAt FROM official_patch WHERE thread_id = ?")
      .get(target.threadId) as { publishedAt: string | null } | undefined;
    const publishedAt = publishedAtOf(input.publishedOn, stored?.publishedAt, now);
    const written = writeNotes(target, {
      version: input.version,
      title: `Patch notes ${input.version}`,
      link: input.link,
      publishedAt,
      headings: [],
      listItems,
      bodyText: input.text,
      provenance: {
        sourceId: PATCH_SOURCE_ID,
        parserName: PARSER.name,
        parserVersion: PARSER.version,
        policy: PARSER.policy,
        artifactPath: "pasted:official_patch.body_text",
        externalId: input.version,
        etag: null,
        lastModified: null,
      },
    }, db, now);
    const recent = now.getTime() - Date.parse(publishedAt) <= WAITING_ANNOUNCE_DAYS * DAY_MS;
    if (written.firstText) setAnnounce(written.threadId, recent, db);
    return { threadId: written.threadId, updated: !written.firstText };
  })();
}
