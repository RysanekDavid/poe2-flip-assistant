import { createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { upsertSummaryJob } from "../../db/patchSummaryQueries";
import { ensurePendingReview, insertSourceSnapshot } from "../../db/sourceQueries";
import { PASTED_THREAD_BASE, PATCH_SOURCE_ID } from "./contracts";
import { patchSummaryInputSha256 } from "./summaryInput";

/*
 * Notes that did not come from a forum staff post (owner paste, poe2db mirror), stored as ordinary
 * official patches so the summary, price impact and patch:review steps apply unchanged. The text is
 * untrusted: it is stored as plain text and reaches the model only as the delimited data block the
 * Coach already builds. One version has one row for its text, whoever delivered it.
 */

const DAY_MS = 86_400_000;

export type NotesParser = "owner-paste" | "poe2db" | "forum";

export interface VersionRow {
  threadId: number;
  /** Whose text the row holds; null = no usable text yet. */
  source: NotesParser | null;
  isHotfixThread: boolean;
  movedUrl: string | null;
}

export interface NotesProvenance {
  sourceId: string;
  parserName: string;
  parserVersion: string;
  policy: string;
  artifactPath: string;
  externalId: string;
  etag: string | null;
  lastModified: string | null;
}

export interface NotesRecord {
  version: string;
  title: string;
  /** Where the text was read; shown to readers. */
  link: string;
  publishedAt: string;
  headings: string[];
  listItems: string[];
  bodyText: string;
  provenance: NotesProvenance;
}

export interface NotesWrite {
  threadId: number;
  /** The version had no text before this write. */
  firstText: boolean;
  textChanged: boolean;
}

const sourceOf = (parser: string | null): NotesParser | null =>
  parser === null ? null : parser === "owner-paste" || parser === "poe2db" ? parser : "forum";

export function versionRows(version: string, db: Database.Database): VersionRow[] {
  const rows = db.prepare(`
    SELECT p.thread_id AS threadId, p.title, p.moved_url AS movedUrl, s.parser_name AS parser
    FROM official_patch p
    LEFT JOIN source_snapshot s ON s.id = p.body_snapshot_id AND p.body_valid = 1
    WHERE lower(p.version_text) = lower(?) ORDER BY p.source_order
  `).all(version) as Array<{ threadId: number; title: string; movedUrl: string | null; parser: string | null }>;
  return rows.map((row) => ({
    threadId: row.threadId,
    source: sourceOf(row.parser),
    isHotfixThread: /hotfix/i.test(row.title),
    movedUrl: row.movedUrl,
  }));
}

/**
 * The row a version's notes belong to: the one already holding external text, else GGG's own forum
 * text, else the bodyless main-notes thread (the 1.0.0 pointer), else none (a new row).
 */
export function notesTarget(rows: readonly VersionRow[]): VersionRow | null {
  return rows.find((row) => row.source === "owner-paste")
    ?? rows.find((row) => row.source === "poe2db")
    ?? rows.find((row) => row.source === "forum" && !row.isHotfixThread)
    ?? rows.find((row) => row.source === null && !row.isHotfixThread)
    ?? null;
}

/**
 * Rows from the non-forum range sort above every forum thread and, among themselves, by publication
 * day, so notes backfilled later do not read as the newest patch.
 */
function sourceOrderOf(threadId: number, publishedAt: string): number {
  return PASTED_THREAD_BASE + Math.floor(Date.parse(publishedAt) / DAY_MS) * 1_000 + (threadId - PASTED_THREAD_BASE);
}

function nextThreadId(db: Database.Database): number {
  const last = db.prepare("SELECT MAX(thread_id) AS id FROM official_patch WHERE thread_id >= ?")
    .get(PASTED_THREAD_BASE) as { id: number | null };
  return (last.id ?? PASTED_THREAD_BASE) + 1;
}

function snapshotOf(record: NotesRecord, nowIso: string, db: Database.Database): number {
  const { provenance, bodyText } = record;
  return insertSourceSnapshot({
    sourceId: provenance.sourceId,
    kind: "thread",
    externalId: provenance.externalId,
    sourceUrl: record.link,
    statusCode: 200,
    etag: provenance.etag,
    lastModified: provenance.lastModified,
    sha256: createHash("sha256").update(bodyText).digest("hex"),
    artifactPath: provenance.artifactPath,
    bytes: Buffer.byteLength(bodyText),
    valid: true,
    parseError: null,
    parserName: provenance.parserName,
    parserVersion: provenance.parserVersion,
    validationPolicy: provenance.policy,
    retrievedAt: nowIso,
  }, db);
}

const INSERT_SQL = `
  INSERT INTO official_patch (thread_id, source_id, source_order, title, version_text, published_at,
    published_text, source_url, index_snapshot_id, body_snapshot_id, body_valid, headings_json,
    list_items_json, body_text)
  VALUES (@threadId, '${PATCH_SOURCE_ID}', @sourceOrder, @title, @version, @publishedAt, @publishedText,
    @link, @snapshotId, @snapshotId, 1, @headings, @listItems, @text)
`;

const BODY_SQL = `
  UPDATE official_patch SET body_snapshot_id = @snapshotId, body_valid = 1, headings_json = @headings,
    list_items_json = @listItems, body_text = @text, updated_at = CURRENT_TIMESTAMP
  WHERE thread_id = @threadId
`;

// A forum thread keeps its own date, link and order: the index sync rewrites those anyway.
const OWN_ROW_SQL = `
  UPDATE official_patch SET source_url = @link, source_order = @sourceOrder,
    published_at = @publishedAt, published_text = @publishedText
  WHERE thread_id = @threadId
`;

/**
 * A first text never resets a review the owner already recorded for the bodyless thread (they read
 * the notes on the official site); a changed text always reopens it.
 */
function reopenReview(threadId: number, firstText: boolean, db: Database.Database): void {
  if (!firstText) return ensurePendingReview(threadId, db);
  db.prepare("INSERT INTO pending_patch_effect (thread_id) VALUES (?) ON CONFLICT(thread_id) DO NOTHING").run(threadId);
}

/** Store (or replace) the text of one version and queue its summary. Call inside a transaction. */
export function writeNotes(
  target: VersionRow | null,
  record: NotesRecord,
  db: Database.Database,
  now: Date,
): NotesWrite {
  const threadId = target?.threadId ?? nextThreadId(db);
  const before = db.prepare("SELECT body_text AS text, body_valid AS valid FROM official_patch WHERE thread_id = ?")
    .get(threadId) as { text: string | null; valid: number } | undefined;
  const firstText = before === undefined || before.text === null || before.valid !== 1;
  const textChanged = before?.text !== record.bodyText || before.valid !== 1;
  const ownRow = threadId >= PASTED_THREAD_BASE;
  const values = {
    threadId,
    title: record.title,
    version: record.version,
    sourceOrder: ownRow ? sourceOrderOf(threadId, record.publishedAt) : threadId,
    publishedAt: record.publishedAt,
    publishedText: record.publishedAt.slice(0, 10),
    link: record.link,
    snapshotId: snapshotOf(record, now.toISOString(), db),
    headings: JSON.stringify(record.headings),
    listItems: JSON.stringify(record.listItems),
    text: record.bodyText,
  };
  if (before === undefined) db.prepare(INSERT_SQL).run(values);
  else {
    db.prepare(BODY_SQL).run(values);
    if (ownRow) db.prepare(OWN_ROW_SQL).run(values);
  }
  if (textChanged) reopenReview(threadId, firstText, db);
  // hash the stored title: a forum thread keeps its own, and re-summarizing hashes what is stored
  const { title } = db.prepare("SELECT title FROM official_patch WHERE thread_id = ?").get(threadId) as { title: string };
  upsertSummaryJob(threadId, patchSummaryInputSha256(title, record.headings, record.listItems), db);
  return { threadId, firstText, textChanged };
}

/** Whether the summary of a version's first text raises an alert. An edit never changes it. */
export function setAnnounce(threadId: number, announce: boolean, db: Database.Database): void {
  db.prepare("UPDATE patch_summary SET announce = ? WHERE thread_id = ? AND announced_at IS NULL")
    .run(announce ? 1 : 0, threadId);
}
