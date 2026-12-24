import { readFileSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";
import { z } from "zod/v3";
import { itemDataDiffSchema } from "../lib/gameDataContract";

type Db = Database.Database;

/*
 * game_data_baseline: the slim data of the newest recorded version (one row), what the next version
 * is diffed against. game_data_update: one timeline entry per version that changed something.
 */
const TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS game_data_baseline (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version TEXT NOT NULL,
    slim_gzip BLOB NOT NULL,
    unconfirmed_version TEXT,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS game_data_update (
    version TEXT PRIMARY KEY,
    previous_version TEXT NOT NULL,
    patch TEXT NOT NULL,
    published_on TEXT NOT NULL,
    diff_json TEXT NOT NULL CHECK (json_valid(diff_json)),
    detected_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`;

export const GAME_DATA_SEED_PATH = join(process.cwd(), "src", "data", "poe2", "updates", "seed.json");

/** Slim data of the seed's newer version, so a fresh database never has to build its baseline. */
export const GAME_DATA_BASELINE_PATH = join(process.cwd(), "src", "data", "poe2", "updates", "baseline.json.gz");

export const gameDataSeedSchema = z.object({
  patch: z.string(),
  publishedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  diff: itemDataDiffSchema,
});

/**
 * Create the tables and store the committed seed diff and baseline (built by build:game-data-seed),
 * so the update shipped with this release shows before the poller ever runs. It never alerts: alerts fire
 * only where the watcher itself records a version. Idempotent.
 */
export function migrateGameData(db: Db): void {
  db.exec(TABLE_SQL);
  const seed = gameDataSeedSchema.parse(JSON.parse(readFileSync(GAME_DATA_SEED_PATH, "utf8")));
  db.prepare(`
    INSERT OR IGNORE INTO game_data_update (version, previous_version, patch, published_on, diff_json)
    VALUES (?, ?, ?, ?, ?)
  `).run(seed.diff.toVersion, seed.diff.fromVersion, seed.patch, seed.publishedOn, JSON.stringify(seed.diff));
  if (!db.prepare("SELECT 1 FROM game_data_baseline WHERE id = 1").get()) {
    // web and poller can open a fresh database at the same moment
    db.prepare("INSERT OR IGNORE INTO game_data_baseline (id, version, slim_gzip) VALUES (1, ?, ?)")
      .run(seed.diff.toVersion, readFileSync(GAME_DATA_BASELINE_PATH));
  }
}
