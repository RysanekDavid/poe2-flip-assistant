import type Database from "better-sqlite3";
import { POE2DB_LICENSE_URL, POE2DB_PARSER_NAME, POE2DB_PARSER_VERSION, POE2DB_SOURCE_ID } from "../sources/patchNotes/poe2db/contracts";

/*
 * patch_mirror: what the poe2db page of each version looked like last time (change detection,
 * conditional requests, hotfix list). thread_id names the official_patch row of that version; no
 * foreign key, because the forum migration may retire forum rows. seen_hotfixes only grows, so a
 * heading that disappears and returns is not announced twice. patch_mirror_retry holds pages that
 * exist but could not be stored. The state row remembers the silent first backfill and any 403/429
 * back-off across restarts.
 */
const TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS patch_mirror (
    version TEXT PRIMARY KEY,
    thread_id INTEGER NOT NULL,
    url TEXT NOT NULL,
    etag TEXT,
    last_modified TEXT,
    content_sha256 TEXT NOT NULL,
    parser_version TEXT NOT NULL,
    hotfixes_json TEXT NOT NULL CHECK (json_valid(hotfixes_json)),
    seen_hotfixes_json TEXT NOT NULL CHECK (json_valid(seen_hotfixes_json)),
    date_approximate INTEGER NOT NULL CHECK (date_approximate IN (0, 1)),
    first_seen_at TEXT NOT NULL,
    checked_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS patch_mirror_retry (
    version TEXT PRIMARY KEY,
    first_failed_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS patch_mirror_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    baselined_at TEXT,
    blocked_until TEXT,
    block_count INTEGER NOT NULL DEFAULT 0
  );
`;

/** Tables and the provenance entry of the mirror. Idempotent. */
export function migratePatchMirror(db: Database.Database): void {
  db.exec(TABLE_SQL);
  db.prepare("INSERT OR IGNORE INTO patch_mirror_state (id) VALUES (1)").run();
  db.prepare(`
    INSERT OR IGNORE INTO source_registry (
      source_id, owner, authority, acquisition, base_url, parser_name, parser_version,
      terms_url, check_cadence_min, legal_review_status
    ) VALUES (?, 'PoE2DB', 'third_party', 'allowlisted_html', 'https://poe2db.tw/us/', ?, ?, ?, 60, 'pending_review')
  `).run(POE2DB_SOURCE_ID, POE2DB_PARSER_NAME, POE2DB_PARSER_VERSION, POE2DB_LICENSE_URL);
}
