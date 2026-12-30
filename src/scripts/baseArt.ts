/*
 * base-art.json: base type name → the game's art path, from the committed RePoE snapshot. Several
 * bases share one picture, so paths are listed once and bases point at them.
 * Run: npm run build:base-art (offline; also run by sync:item-art).
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR, loadSnapshot, CRAFTABLE_CLASS_IDS, type Repoe } from "./repoe/snapshot";
import { artFile } from "../lib/gameArt";

export const BASE_ART_FILE = join(DATA_DIR, "base-art.json");
const EXTRA_CLASS_IDS = ["LifeFlask", "ManaFlask", "UtilityFlask", "TowerAugmentation", "Relic"];

export interface BaseArt {
  paths: string[];
  bases: Record<string, number>;
}

function artPath(raw: Repoe["base_items"][string], name: string): string {
  const vi: unknown = raw.visual_identity;
  if (typeof vi !== "object" || vi === null || !("dds_file" in vi) || typeof vi.dds_file !== "string") throw new Error(`${name}: no dds_file in RePoE`);
  const path = /^Art\/(.+)\.dds$/.exec(vi.dds_file)?.[1];
  if (!path) throw new Error(`${name}: unexpected dds path ${vi.dds_file}`);
  artFile(path); // throws on a path the app could not address
  return path;
}

export function buildBaseArt(): BaseArt {
  const classes = new Set([...CRAFTABLE_CLASS_IDS, ...EXTRA_CLASS_IDS]);
  const byName = new Map<string, string>();
  for (const base of Object.values(loadSnapshot().repoe.base_items)) {
    if (!base.name || base.release_state !== "released" || !classes.has(base.item_class)) continue;
    // a few names have two pictures (Shrine Sceptre per variant): the first listed one is used
    if (!byName.has(base.name)) byName.set(base.name, artPath(base, base.name));
  }
  const paths = [...new Set(byName.values())].sort();
  const index = new Map(paths.map((p, i) => [p, i]));
  const names = [...byName.keys()].sort();
  return { paths, bases: Object.fromEntries(names.map((n) => [n, index.get(byName.get(n) ?? "") ?? 0])) };
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("/baseArt.ts")) {
  const art = buildBaseArt();
  writeFileSync(BASE_ART_FILE, `${JSON.stringify(art)}\n`);
  console.log(`[base-art] ${Object.keys(art.bases).length} bases, ${art.paths.length} pictures`);
}
