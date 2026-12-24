/*
 * One-off generator of the committed seed diff: the previous release's RePoE artifact (read from
 * git) against the committed snapshot. No network.
 *
 *   npm run build:game-data-seed -- --from <rev>:src/data/poe2/repoe/<catalog>.json.gz --published YYYY-MM-DD
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { z } from "zod/v3";
import { GAME_DATA_BASELINE_PATH, GAME_DATA_SEED_PATH, gameDataSeedSchema } from "../db/gameDataMigrations";
import { diffSlim } from "../sources/gameData/diff";
import { gamePatchOf } from "../sources/gameData/version";
import { normalizeRepoe } from "./gameData/normalize";
import { loadSnapshot, parseSnapshotShape, RepoeSchema } from "./repoe/snapshot";

const oldSchema = RepoeSchema.extend({ repoe_version: z.string().min(1) });

function arg(name: string): string {
  const value = process.argv[process.argv.indexOf(name) + 1];
  if (!process.argv.includes(name) || !value) {
    throw new Error("usage: build:game-data-seed -- --from <rev>:<artifact path> --published YYYY-MM-DD");
  }
  return value;
}

function main(): void {
  const gzipped = execFileSync("git", ["show", arg("--from")], { maxBuffer: 256 * 1_048_576 });
  const old = parseSnapshotShape(oldSchema, JSON.parse(gunzipSync(gzipped).toString("utf8")), "old RePoE artifact");
  const current = loadSnapshot();
  const version = current.manifest.repoe_version;
  const baseline = normalizeRepoe(current.repoe, version);
  const diff = diffSlim(normalizeRepoe(old.sources, old.repoe_version), baseline);
  const seed = gameDataSeedSchema.parse({ patch: gamePatchOf(version), publishedOn: arg("--published"), diff });
  mkdirSync(dirname(GAME_DATA_SEED_PATH), { recursive: true });
  writeFileSync(GAME_DATA_SEED_PATH, `${JSON.stringify(seed)}\n`, "utf8");
  writeFileSync(GAME_DATA_BASELINE_PATH, gzipSync(Buffer.from(JSON.stringify(baseline)), { level: 9 }));
  const changes = diff.groups.reduce((n, g) => n + g.changes.length, 0);
  console.log(`[game-data-seed] ${diff.fromVersion} -> ${diff.toVersion}: ${diff.groups.length} groups, ${changes} changes`);
}

main();
