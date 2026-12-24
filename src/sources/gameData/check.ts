import type Database from "better-sqlite3";
import { getDb } from "../../db/database";
import {
  insertGameDataUpdate,
  markUnconfirmedVersion,
  readGameDataBaseline,
  readUnconfirmedVersion,
  writeGameDataBaseline,
} from "../../db/gameDataQueries";
import { NEW_PATCH_NOTES_URL, type ItemDataDiff } from "../../lib/gameDataContract";
import { firePatchAlert } from "../patchNotes/patchAlert";
import { diffSlim } from "./diff";
import type { SlimData } from "./slim";
import { compareDataVersions, gamePatchOf } from "./version";

export interface GameDataDeps {
  fetchVersion: () => Promise<string>;
  extractRemote: (version: string) => Promise<SlimData>;
  now?: () => Date;
  db?: Database.Database;
}

export interface GameDataCheck {
  version: string;
  /** A newer version with no item changes, seen for the first time: believed only if it repeats. */
  deferred?: boolean;
  /** null = nothing newer than what is recorded (or deferred). */
  recorded: { previousVersion: string; changes: number; alerted: boolean } | null;
}

const countChanges = (diff: ItemDataDiff): number => diff.groups.reduce((n, g) => n + g.changes.length, 0);

export function gameDataAlertMessage(patch: string, diff: ItemDataDiff): string {
  const changes = diff.groups.flatMap((g) => g.changes);
  const mods = changes.filter((c) => c.kind.startsWith("mod_")).length;
  const bases = changes.length - mods;
  const counted = changes.length === 0 ? "no item data changes" : `${mods} modifier and ${bases} base changes`;
  return `Game data ${patch}: ${counted}. Item data only; read the official patch notes for skill and balance changes.`;
}

/** Below this share of the previous size the export is broken, not a patch. */
const MIN_KEPT_SHARE = 0.5;

/** A truncated or empty export would read as a mass removal, alert everyone and become the baseline. */
function assertPlausible(prev: SlimData, next: SlimData): void {
  const sizes = (d: SlimData) => ({
    modifiers: Object.keys(d.mods).length,
    "class modifiers": Object.values(d.classes).reduce((n, ids) => n + ids.length, 0),
    bases: Object.keys(d.bases).length,
  });
  const after = sizes(next);
  for (const [what, before] of Object.entries(sizes(prev)) as Array<[keyof typeof after, number]>) {
    if (after[what] < before * MIN_KEPT_SHARE) {
      throw new Error(`game data ${next.repoeVersion} has ${after[what]} ${what}, ${prev.repoeVersion} had ${before}: refusing the export`);
    }
  }
}

/**
 * Record one newer version: the timeline entry, the alert and the new baseline commit together, so
 * a restart can neither lose the alert nor send it twice. A re-export that changes nothing within
 * the same game patch only moves the baseline.
 */
function record(prev: SlimData, next: SlimData, diff: ItemDataDiff, now: Date, db: Database.Database): GameDataCheck["recorded"] {
  const version = next.repoeVersion;
  const patch = gamePatchOf(version);
  const news = diff.groups.length > 0 || patch !== gamePatchOf(prev.repoeVersion);
  return db.transaction(() => {
    const inserted = news && insertGameDataUpdate(
      { version, previousVersion: prev.repoeVersion, patch, publishedOn: now.toISOString().slice(0, 10), diff },
      db,
    );
    if (inserted) {
      firePatchAlert({
        itemId: `gamedata:${version}`,
        versionText: patch,
        title: "Item data update",
        message: gameDataAlertMessage(patch, diff),
        sourceUrl: NEW_PATCH_NOTES_URL,
      }, db);
    }
    writeGameDataBaseline(next, db);
    return { previousVersion: prev.repoeVersion, changes: countChanges(diff), alerted: inserted };
  })();
}

/** One index request; the large exports are read only when it names a newer version. */
export async function checkGameData(deps: GameDataDeps): Promise<GameDataCheck> {
  const db = deps.db ?? getDb();
  const baseline = readGameDataBaseline(db);
  if (!baseline) throw new Error("game data baseline is missing: run npm run db:migrate");
  const version = await deps.fetchVersion();
  if (compareDataVersions(version, baseline.repoeVersion) <= 0) return { version: baseline.repoeVersion, recorded: null };
  const next = await deps.extractRemote(version);
  if (next.repoeVersion !== version) throw new Error(`extractor returned ${next.repoeVersion}, expected ${version}`);
  assertPlausible(baseline, next);
  const diff = diffSlim(baseline, next);
  // An empty diff is also what a stale CDN copy looks like; recording it would hide the real one.
  if (diff.groups.length === 0 && readUnconfirmedVersion(db) !== version) {
    markUnconfirmedVersion(version, db);
    return { version, deferred: true, recorded: null };
  }
  return { version, recorded: record(baseline, next, diff, (deps.now ?? (() => new Date()))(), db) };
}
