import type Database from "better-sqlite3";
import { getDb } from "../../db/database";
import { insertGameDataUpdate, readGameDataBaseline, writeGameDataBaseline } from "../../db/gameDataQueries";
import { NEW_PATCH_NOTES_URL, type ItemDataDiff } from "../../lib/gameDataContract";
import { firePatchAlert } from "../patchNotes/patchAlert";
import { diffSlim } from "./diff";
import type { SlimData } from "./slim";
import { compareDataVersions, gamePatchOf } from "./version";

export interface GameDataDeps {
  fetchVersion: () => Promise<string>;
  extractCommitted: () => Promise<SlimData>;
  extractRemote: (version: string) => Promise<SlimData>;
  now?: () => Date;
  db?: Database.Database;
}

export interface GameDataCheck {
  version: string;
  /** null = nothing newer than what is recorded. */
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

/**
 * Record one newer version: the timeline entry, the alert and the new baseline commit together, so
 * a restart can neither lose the alert nor send it twice. A re-export that changes nothing within
 * the same game patch only moves the baseline.
 */
function record(prev: SlimData, next: SlimData, now: Date, db: Database.Database): GameDataCheck["recorded"] {
  const diff = diffSlim(prev, next);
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
  let baseline = readGameDataBaseline(db);
  if (!baseline) {
    baseline = await deps.extractCommitted();
    writeGameDataBaseline(baseline, db);
  }
  const version = await deps.fetchVersion();
  if (compareDataVersions(version, baseline.repoeVersion) <= 0) return { version: baseline.repoeVersion, recorded: null };
  const next = await deps.extractRemote(version);
  if (next.repoeVersion !== version) throw new Error(`extractor returned ${next.repoeVersion}, expected ${version}`);
  return { version, recorded: record(baseline, next, (deps.now ?? (() => new Date()))(), db) };
}
