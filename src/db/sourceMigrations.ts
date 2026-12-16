import type Database from "better-sqlite3";
import {
  PATCH_FORUM_ID,
  PATCH_INDEX_URL,
  PATCH_PARSER_NAME,
  PATCH_PARSER_VERSION,
  PATCH_SOURCE_ID,
} from "../sources/patchNotes/contracts";

type Db = Database.Database;

const OTHER_FORUM_INDEX_SNAPSHOTS = `
  SELECT id FROM source_snapshot
  WHERE source_id = ? AND snapshot_kind = 'index' AND external_id <> ?
`;

/*
 * Each language forum carries its own copy of a patch under a different thread id. Rows indexed
 * from a forum we no longer read (German 2222 until 2026-09) would stay body-sync targets
 * forever — failing the English check every run — and Coach would count them as pending
 * reviews. Only the derived rows go; raw snapshots and their artifacts stay for provenance.
 *
 * Reviews are logged, not carried over: one version maps to many English threads (0.5.5 is the
 * notes plus ten hotfixes) and the German forum skipped some, so copying a disposition by
 * version_text could clear a hotfix nobody reviewed. The log lets the owner re-apply them.
 */
interface RetiredPatch {
  threadId: number;
  versionText: string;
  title: string;
  disposition: string | null;
  reviewer: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
}

export function retiredPatchLine(row: RetiredPatch): string {
  const review = row.disposition == null || row.disposition === "pending"
    ? `review=${row.disposition ?? "none"}`
    : `review=${row.disposition} by ${row.reviewer ?? "?"} at ${row.reviewedAt ?? "?"}: ${JSON.stringify(row.reviewNote ?? "")}`;
  return `thread ${row.threadId} version=${row.versionText} title=${JSON.stringify(row.title)} ${review}`;
}

function retireOtherForumPatches(db: Db): void {
  const rows = db.prepare(`
    SELECT p.thread_id AS threadId, p.version_text AS versionText, p.title,
      e.disposition, e.reviewer, e.review_note AS reviewNote, e.reviewed_at AS reviewedAt
    FROM official_patch p LEFT JOIN pending_patch_effect e ON e.thread_id = p.thread_id
    WHERE p.index_snapshot_id IN (${OTHER_FORUM_INDEX_SNAPSHOTS})
    ORDER BY p.thread_id
  `).all(PATCH_SOURCE_ID, PATCH_FORUM_ID) as RetiredPatch[];
  const removeReview = db.prepare("DELETE FROM pending_patch_effect WHERE thread_id = ?");
  const removeEvidence = db.prepare(
    "DELETE FROM evidence_link WHERE entity_kind = 'official_patch' AND entity_id = ?",
  );
  const removePatch = db.prepare("DELETE FROM official_patch WHERE thread_id = ?");
  // patch_summary is created after this migration on first boot, so it may not exist yet.
  const hasSummaries = db.prepare(
    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'patch_summary'",
  ).get() != null;
  const removeSummary = hasSummaries ? db.prepare("DELETE FROM patch_summary WHERE thread_id = ?") : null;
  for (const { threadId } of rows) {
    removeSummary?.run(threadId);
    removeReview.run(threadId);
    removeEvidence.run(String(threadId));
    removePatch.run(threadId);
  }
  if (rows.length > 0) {
    console.warn(
      `[patch-notes] retired ${rows.length} patch thread(s) indexed from a forum other than ${PATCH_FORUM_ID}; `
      + "re-review their English threads:",
    );
    for (const row of rows) console.warn(`[patch-notes]   ${retiredPatchLine(row)}`);
  }
  // An index from another forum is no evidence that the current one was ever checked.
  db.prepare(`
    UPDATE source_sync_state SET index_etag = NULL, index_last_modified = NULL,
      last_success_at = NULL, last_valid_index_snapshot_id = NULL,
      valid_index_parser_version = NULL, valid_index_validation_policy = NULL,
      updated_at = CURRENT_TIMESTAMP
    WHERE source_id = ? AND last_valid_index_snapshot_id IN (${OTHER_FORUM_INDEX_SNAPSHOTS})
  `).run(PATCH_SOURCE_ID, PATCH_SOURCE_ID, PATCH_FORUM_ID);
}

export function migratePatchProvenance(db: Db): void {
  const foreignKeysEnabled = db.pragma("foreign_keys", { simple: true }) === 1;
  db.pragma("foreign_keys = OFF");
  const migrate = db.transaction(() => {
    addMigrationColumns(db, "source_registry", [
      ["parser_name", "TEXT NOT NULL DEFAULT 'unknown'"],
      ["parser_version", "TEXT NOT NULL DEFAULT 'legacy'"],
      ["terms_url", "TEXT NOT NULL DEFAULT ''"],
      ["check_cadence_min", "INTEGER NOT NULL DEFAULT 30 CHECK (check_cadence_min > 0)"],
      ["legal_review_status", "TEXT NOT NULL DEFAULT 'pending_review'"],
      ["legal_reviewed_at", "TEXT"],
    ]);
    addMigrationColumns(db, "source_sync_state", [["valid_index_parser_version", "TEXT"]]);
    addMigrationColumns(db, "source_sync_state", [["valid_index_validation_policy", "TEXT"]]);
    addMigrationColumns(db, "official_patch", [["moved_url", "TEXT"]]);
    if (legacySnapshotNeedsRebuild(db)) rebuildLegacySourceSnapshots(db);
    seedPatchSource(db);
    retireOtherForumPatches(db);
    const violations = db.prepare("PRAGMA foreign_key_check").all();
    if (violations.length > 0) {
      throw new Error(`patch provenance migration produced ${violations.length} foreign-key violation(s)`);
    }
  });
  try {
    migrate();
  } finally {
    db.pragma(`foreign_keys = ${foreignKeysEnabled ? "ON" : "OFF"}`);
  }
}

function addMigrationColumns(db: Db, table: string, columns: Array<[string, string]>): void {
  const existing = new Set(
    (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((row) => row.name),
  );
  for (const [name, definition] of columns) {
    if (!existing.has(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  }
}

function legacySnapshotNeedsRebuild(db: Db): boolean {
  const row = db.prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'source_snapshot'",
  ).get() as { sql: string } | undefined;
  if (!row) throw new Error("source_snapshot table is missing after schema initialization");
  const normalized = row.sql.replace(/\s+/g, " ").toLowerCase();
  return !/unique\s*\([^)]*parser_name[^)]*parser_version[^)]*validation_policy[^)]*\)/.test(normalized);
}

function rebuildLegacySourceSnapshots(db: Db): void {
  const columns = new Set(
    (db.prepare("PRAGMA table_info(source_snapshot)").all() as Array<{ name: string }>).map((row) => row.name),
  );
  const parserName = columns.has("parser_name")
    ? "COALESCE(parser_name, 'ggg-forum-patch-notes')"
    : "'ggg-forum-patch-notes'";
  const parserVersion = columns.has("parser_version") ? "COALESCE(parser_version, '1')" : "'1'";
  db.exec(`
    CREATE TABLE source_snapshot_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id TEXT NOT NULL REFERENCES source_registry(source_id),
      snapshot_kind TEXT NOT NULL CHECK (snapshot_kind IN ('index', 'thread')),
      external_id TEXT NOT NULL, source_url TEXT NOT NULL, http_status INTEGER NOT NULL,
      etag TEXT, last_modified TEXT, content_sha256 TEXT NOT NULL, artifact_path TEXT NOT NULL,
      content_bytes INTEGER NOT NULL, valid INTEGER NOT NULL CHECK (valid IN (0, 1)),
      parse_error TEXT, parser_name TEXT NOT NULL, parser_version TEXT NOT NULL,
      validation_policy TEXT NOT NULL,
      retrieved_at DATETIME NOT NULL,
      UNIQUE(
        source_id, snapshot_kind, external_id, content_sha256,
        parser_name, parser_version, validation_policy
      )
    );
    INSERT INTO source_snapshot_new (
      id, source_id, snapshot_kind, external_id, source_url, http_status, etag, last_modified,
      content_sha256, artifact_path, content_bytes, valid, parse_error, parser_name,
      parser_version, validation_policy, retrieved_at
    ) SELECT id, source_id, snapshot_kind, external_id, source_url, http_status, etag,
      last_modified, content_sha256, artifact_path, content_bytes, valid, parse_error,
      ${parserName}, ${parserVersion},
      CASE snapshot_kind WHEN 'index' THEN 'index:legacy' ELSE 'thread:structured-staff-body-v1' END,
      retrieved_at FROM source_snapshot;
    DROP TABLE source_snapshot;
    ALTER TABLE source_snapshot_new RENAME TO source_snapshot;
    CREATE INDEX idx_source_snapshot_lookup
      ON source_snapshot(source_id, snapshot_kind, external_id, id DESC);
  `);
  db.prepare(`
    UPDATE source_sync_state SET valid_index_parser_version = '1'
    WHERE last_valid_index_snapshot_id IS NOT NULL AND valid_index_parser_version IS NULL
  `).run();
  db.prepare(`
    UPDATE source_sync_state SET valid_index_validation_policy = 'index:legacy'
    WHERE last_valid_index_snapshot_id IS NOT NULL AND valid_index_validation_policy IS NULL
  `).run();
}

function seedPatchSource(db: Db): void {
  db.prepare(`
    INSERT INTO source_registry (
      source_id, owner, authority, acquisition, base_url, parser_name, parser_version,
      terms_url, check_cadence_min, legal_review_status
    ) VALUES (?, 'Grinding Gear Games', 'official', 'allowlisted_html', ?, ?, ?, ?, 30, 'pending_review')
    ON CONFLICT(source_id) DO UPDATE SET parser_name = excluded.parser_name,
      parser_version = excluded.parser_version, terms_url = excluded.terms_url,
      check_cadence_min = excluded.check_cadence_min, base_url = excluded.base_url
  `).run(
    "ggg_poe2_patch_notes",
    PATCH_INDEX_URL,
    PATCH_PARSER_NAME,
    PATCH_PARSER_VERSION,
    "https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy",
  );
  db.prepare(`
    INSERT INTO source_sync_state (source_id) VALUES (?) ON CONFLICT(source_id) DO NOTHING
  `).run("ggg_poe2_patch_notes");
}
