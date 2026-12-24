import type Database from "better-sqlite3";
import { z } from "zod/v3";
import { getDb } from "./database";

type Db = Database.Database;

export interface MirrorPage {
  version: string;
  threadId: number;
  url: string;
  etag: string | null;
  lastModified: string | null;
  contentSha256: string;
  parserVersion: string;
  hotfixes: string[];
  dateApproximate: boolean;
}

export interface MirrorState {
  /** Set once a run has completed; versions first seen before that are never announced. */
  baselinedAt: string | null;
  blockedUntil: string | null;
  blockCount: number;
}

type RawPage = Omit<MirrorPage, "hotfixes" | "dateApproximate"> & { hotfixesJson: string; dateApproximate: number };

const hotfixesSchema = z.array(z.string());

export function mirrorPages(db: Db = getDb()): MirrorPage[] {
  const rows = db.prepare(`
    SELECT version, thread_id AS threadId, url, etag, last_modified AS lastModified,
      content_sha256 AS contentSha256, parser_version AS parserVersion, hotfixes_json AS hotfixesJson,
      date_approximate AS dateApproximate
    FROM patch_mirror
  `).all() as RawPage[];
  return rows.map(({ hotfixesJson, dateApproximate, ...row }) => ({
    ...row,
    hotfixes: hotfixesSchema.parse(JSON.parse(hotfixesJson)),
    dateApproximate: dateApproximate === 1,
  }));
}

export function upsertMirrorPage(page: MirrorPage, nowIso: string, db: Db = getDb()): void {
  const { hotfixes, dateApproximate, ...columns } = page;
  db.prepare(`
    INSERT INTO patch_mirror (version, thread_id, url, etag, last_modified, content_sha256,
      parser_version, hotfixes_json, date_approximate, first_seen_at, checked_at)
    VALUES (@version, @threadId, @url, @etag, @lastModified, @contentSha256, @parserVersion,
      @hotfixesJson, @dateApproximate, @nowIso, @nowIso)
    ON CONFLICT(version) DO UPDATE SET thread_id = excluded.thread_id, url = excluded.url,
      etag = excluded.etag, last_modified = excluded.last_modified,
      content_sha256 = excluded.content_sha256, parser_version = excluded.parser_version,
      hotfixes_json = excluded.hotfixes_json, checked_at = excluded.checked_at
  `).run({ ...columns, hotfixesJson: JSON.stringify(hotfixes), dateApproximate: dateApproximate ? 1 : 0, nowIso });
}

export function touchMirrorPage(version: string, nowIso: string, db: Db = getDb()): void {
  db.prepare("UPDATE patch_mirror SET checked_at = ? WHERE version = ?").run(nowIso, version);
}

export function mirrorState(db: Db = getDb()): MirrorState {
  const row = db.prepare(`
    SELECT baselined_at AS baselinedAt, blocked_until AS blockedUntil, block_count AS blockCount
    FROM patch_mirror_state WHERE id = 1
  `).get() as MirrorState | undefined;
  if (!row) throw new Error("patch_mirror_state is missing; run the database migrations");
  return row;
}

export function writeMirrorState(state: MirrorState, db: Db = getDb()): void {
  db.prepare(`
    UPDATE patch_mirror_state SET baselined_at = @baselinedAt, blocked_until = @blockedUntil,
      block_count = @blockCount WHERE id = 1
  `).run(state);
}
