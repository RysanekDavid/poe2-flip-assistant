import { gunzipSync, gzipSync } from "node:zlib";
import type Database from "better-sqlite3";
import { getDb } from "./database";
import { itemDataDiffSchema, type ItemDataDiff } from "../lib/gameDataContract";
import { slimDataSchema, type SlimData } from "../sources/gameData/slim";

type Db = Database.Database;

export interface StoredGameUpdate {
  version: string;
  previousVersion: string;
  patch: string;
  publishedOn: string;
  diff: ItemDataDiff;
}

export function readGameDataBaseline(db: Db = getDb()): SlimData | null {
  const row = db.prepare("SELECT slim_gzip AS slim FROM game_data_baseline WHERE id = 1").get() as
    | { slim: Buffer }
    | undefined;
  return row ? slimDataSchema.parse(JSON.parse(gunzipSync(row.slim).toString("utf8"))) : null;
}

export function writeGameDataBaseline(slim: SlimData, db: Db = getDb()): void {
  db.prepare(`
    INSERT INTO game_data_baseline (id, version, slim_gzip) VALUES (1, ?, ?)
    ON CONFLICT(id) DO UPDATE SET version = excluded.version, slim_gzip = excluded.slim_gzip,
      unconfirmed_version = NULL, updated_at = CURRENT_TIMESTAMP
  `).run(slim.repoeVersion, gzipSync(Buffer.from(JSON.stringify(slim))));
}

/** A newer version that showed no item changes once; the next check has to agree before it counts. */
export function readUnconfirmedVersion(db: Db = getDb()): string | null {
  const row = db.prepare("SELECT unconfirmed_version AS version FROM game_data_baseline WHERE id = 1").get() as
    | { version: string | null }
    | undefined;
  return row?.version ?? null;
}

export function markUnconfirmedVersion(version: string, db: Db = getDb()): void {
  db.prepare("UPDATE game_data_baseline SET unconfirmed_version = ? WHERE id = 1").run(version);
}

/** False when this version is already recorded, so its alert can never fire twice. */
export function insertGameDataUpdate(update: StoredGameUpdate, db: Db = getDb()): boolean {
  return db.prepare(`
    INSERT OR IGNORE INTO game_data_update (version, previous_version, patch, published_on, diff_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(update.version, update.previousVersion, update.patch, update.publishedOn, JSON.stringify(update.diff))
    .changes === 1;
}

/** Newest first. */
export function listGameDataUpdates(limit: number, db: Db = getDb()): StoredGameUpdate[] {
  const rows = db.prepare(`
    SELECT version, previous_version AS previousVersion, patch, published_on AS publishedOn, diff_json AS diffJson
    FROM game_data_update ORDER BY published_on DESC, detected_at DESC LIMIT ?
  `).all(limit) as Array<Omit<StoredGameUpdate, "diff"> & { diffJson: string }>;
  return rows.map(({ diffJson, ...row }) => ({ ...row, diff: itemDataDiffSchema.parse(JSON.parse(diffJson)) }));
}
