/* `npm run craft:demand -- "<folder>" "<league>"` — writes src/data/poe2/builds/craft-demand.json from the owner's
 * build export (character-*.json + meta.json). Only the ascendancy and the gear are read; account and
 * character names never leave the parsed file. Offline: it fetches nothing. */
import { readdirSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod/v3";
import { aggregateDemand, type WornCharacter } from "../core/craftDemand/aggregate";
import { CRAFT_DEMAND_PATH, specDigest } from "../core/craftDemand/load";
import { craftDemandSchema } from "../core/craftDemand/schema";
import { readWornItem, type RawItem, type WornItem } from "../core/craftDemand/wornItem";
import { RECIPES } from "../core/craftRecipes";

const texts = z.array(z.string()).optional();
const itemSchema: z.ZodType<RawItem> = z.object({
  baseType: z.string(),
  rarity: z.string(),
  slot: z.number(),
  explicitMods: texts,
  implicitMods: texts,
  craftedMods: texts,
  desecratedMods: texts,
  properties: z.array(z.object({ name: z.string(), values: z.array(z.tuple([z.string(), z.number()])).optional() })).optional(),
});
const characterSchema = z.object({
  class: z.string(),
  level: z.number().int(),
  lastCheckedUtc: z.string(),
  items: z.array(itemSchema),
  jewels: z.array(itemSchema),
});
const metaSchema = z.object({ total: z.number().int(), classes: z.array(z.object({ value: z.string(), count: z.number().int() })) });

/** Worn gear only. The rest are charms, limbs, runes and the like. */
const GEAR_SLOTS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 15, 16, 26, 27]);
const READ_AT_ONCE = 64;
const MIN_LEVEL = 95;

/** Rare worn gear the item classes in wornItem.ts do not cover: printed, so a renamed class cannot vanish. */
const unknownKinds = new Map<string, number>();

interface Read {
  character: WornCharacter;
  level: number;
  day: string;
}

async function readCharacter(path: string): Promise<Read> {
  const c = characterSchema.parse(JSON.parse(await readFile(path, "utf8")));
  const worn = c.items.filter((i) => GEAR_SLOTS.has(i.slot));
  const gear = worn.map((i) => readWornItem(i));
  worn.forEach((raw, i) => {
    if (raw.rarity !== "Rare" || gear[i]) return;
    const kind = raw.properties?.[0]?.name ?? "no item class";
    unknownKinds.set(kind, (unknownKinds.get(kind) ?? 0) + 1);
  });
  const items = [...gear, ...c.jewels.map((j) => readWornItem(j, true))].filter((i): i is WornItem => i !== null);
  return { character: { ascendancy: c.class, items }, level: c.level, day: c.lastCheckedUtc.slice(0, 10) };
}

async function main(folder: string | undefined, league: string | undefined): Promise<void> {
  if (!folder || !league) throw new Error('usage: npm run craft:demand -- "<folder with character-*.json and meta.json>" "<league>"');
  const meta = metaSchema.parse(JSON.parse(await readFile(join(folder, "meta.json"), "utf8")));
  const files = readdirSync(folder).filter((f) => f.startsWith("character-") && f.endsWith(".json"));
  if (files.length === 0) throw new Error(`no character-*.json in ${folder}`);
  const all: Read[] = [];
  for (let i = 0; i < files.length; i += READ_AT_ONCE) {
    all.push(...(await Promise.all(files.slice(i, i + READ_AT_ONCE).map((f) => readCharacter(join(folder, f))))));
  }
  // the export is of characters above MIN_LEVEL; one that lost a level since is not what it is about
  const read = all.filter((r) => r.level >= MIN_LEVEL);
  const days = read.map((r) => r.day).sort();
  const file = craftDemandSchema.parse(
    aggregateDemand({
      meta: {
        source: "poe.ninja builds",
        league,
        from: days[0] ?? "",
        to: days.at(-1) ?? "",
        minLevel: MIN_LEVEL,
        population: meta.total,
      },
      characters: read.map((r) => r.character),
      population: new Map(meta.classes.map((c) => [c.value, c.count])),
      recipes: RECIPES,
      digest: specDigest,
    }),
  );
  // one line per class keeps a refresh readable as a diff
  const text = JSON.stringify(file, null, 1).replace(/\{\s+("(?:n|name)"[^{}]*?)\s+\}/g, (_, body: string) => `{ ${body.replace(/\s*\n\s*/g, " ")} }`);
  writeFileSync(CRAFT_DEMAND_PATH, `${text}\n`);
  console.log(`${read.length} characters, ${file.ascendancies.length} ascendancies → ${CRAFT_DEMAND_PATH} (${Math.round(text.length / 1024)} KB)`);
  const unknown = [...unknownKinds].sort((a, b) => b[1] - a[1]).map(([kind, n]) => `${kind} (${n})`);
  if (unknown.length > 0) console.warn(`rare gear of a kind wornItem.ts does not know, not counted: ${unknown.join(", ")}`);
  for (const [key, d] of Object.entries(file.recipes).sort((a, b) => b[1].share - a[1].share)) console.log(`${d.share.toFixed(2).padStart(6)}%  ${String(d.n).padStart(5)}  ${key}`);
}

// a league typed without quotes arrives as several arguments: refuse it instead of storing its first word
if (process.argv.length > 4) throw new Error('quote the folder and the league: npm run craft:demand -- "<folder>" "<league>"');
main(process.argv[2], process.argv[3]).catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
