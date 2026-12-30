import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod/v3";
import { PriceQuoteSchema, unknownPrice, type PriceQuote } from "../../core/craft/pricing/contract";
import type { PriceStep } from "../../core/craft/pricing/steps";
import type { FinishedSearch } from "../../core/craft/engine/buyCompare";
import type { MeasuredPrice } from "../../core/craft/engine/coverage";
import { assumedPrice, costOf, type EngineQuote, type MaterialPrices } from "../../core/craft/engine/prices";
import type { Rune, SideMod } from "../../core/craft/engine/weaponValue";
import type { CraftCatalog } from "../../core/tools/craftmoves/catalog";
import { BOW_RUNE, BOW_SIDE_MODS, bowSideModIds } from "../../core/craft/targets/physicalBow";

/** Reads the price files the craft scripts run on. Nothing here asks the network. */

const MaterialFileSchema = z.object({ league: z.string().min(1), fetchedAt: z.string().min(1), source: z.string().min(1), prices: z.record(z.number().positive()) });
export type MaterialFile = z.infer<typeof MaterialFileSchema>;

export const readMaterials = (path: string): MaterialFile => MaterialFileSchema.parse(JSON.parse(readFileSync(path, "utf8")));

/** "sanguine-iron=0.8:0.6:1.2" -> an assumed price with its range. A price left out is refused: it must not become 0. */
export function parseAssumption(text: string): [string, EngineQuote] {
  const [id = "", numbers = "", ...more] = text.split("=");
  const parts = numbers.split(":").map((x) => (x.trim() === "" ? NaN : Number(x)));
  const [value, low = value, high = value] = parts;
  if (id.trim() === "" || more.length > 0 || parts.length > 3 || value == null || parts.some((x) => !(Number.isFinite(x) && x > 0))) throw new Error(`--assume needs id=value[:low:high] with prices above 0, got "${text}"`);
  return [id, assumedPrice(value, "typed in on the command line", { low: low!, high: high! })];
}

export function materialPrices(file: MaterialFile, assumed: ReadonlyMap<string, EngineQuote>): MaterialPrices {
  const capturedAt = Date.parse(file.fetchedAt);
  if (!Number.isFinite(capturedAt)) throw new Error(`fetchedAt "${file.fetchedAt}" is not a date`);
  const quotes = new Map<string, EngineQuote>(Object.entries(file.prices).map(([id, value]) => [id, PriceQuoteSchema.parse({
    status: "priced", league: file.league, value, low: value, high: value, sellers: null, matched: null, depth: null, kind: "trade", source: "ninja", capturedAt, confidence: "medium", reason: "exchange price", queryUrl: null,
  })]));
  for (const [id, q] of assumed) quotes.set(id, q);
  return { quote: (id) => quotes.get(id) ?? unknownPrice(file.league, `no exchange price for ${id}`) };
}

const SearchFileSchema = z.object({
  planId: z.string().min(1),
  quote: PriceQuoteSchema,
  query: z.object({ ilvlMin: z.number().int().nullish() }),
  /** What one Divine Orb bought when the search was made. */
  rates: z.object({ exaltPerDivine: z.number().positive(), chaosPerDivine: z.number().positive() }),
  listings: z.array(z.object({ price: z.object({ amount: z.number().positive(), currency: z.string() }), item: z.object({ ilvl: z.number().int().nullish() }) })),
});
type SearchFile = z.infer<typeof SearchFileSchema>;

/** Listed prices in Divine Orbs, cheapest first. One in another currency proves nothing, so it is left out. */
function asksOf({ listings, rates }: SearchFile): number[] {
  const per: Readonly<Record<string, number>> = { divine: 1, exalted: rates.exaltPerDivine, chaos: rates.chaosPerDivine };
  return listings.flatMap(({ price }) => (per[price.currency] ? [price.amount / per[price.currency]!] : [])).sort((a, b) => a - b);
}

export type BowPrices = ReadonlyMap<string, MeasuredPrice>;

/** Newest price per planned search from the raw files of the bow price measurement. */
export function readQuotes(dir: string): BowPrices {
  const out = new Map<string, MeasuredPrice>();
  // file names start with the capture time, so the last one read is the newest
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const file = SearchFileSchema.parse(JSON.parse(readFileSync(join(dir, f), "utf8")));
    const { planId, quote, query, listings } = file;
    // a listing without a level proves nothing, so it counts as the lowest
    out.set(planId, { id: planId, quote, searchedFrom: query.ilvlMin ?? null, listed: listings.map((l) => l.item.ilvl ?? 1), asks: asksOf(file) });
  }
  if (out.size === 0) throw new Error(`no price files in ${dir}`);
  return out;
}

export function dpsSteps(prices: BowPrices): Array<PriceStep<PriceQuote>> {
  const steps = [...prices].flatMap(([id, { quote }]) => {
    const at = /^rare-(\d+)$/.exec(id)?.[1];
    return at ? [{ at: Number(at), quote }] : [];
  });
  if (steps.length === 0) throw new Error("no rare-<dps> price steps among the price files");
  return steps.sort((a, b) => a.at - b.at);
}

/**
 * What a side mod adds at each measured step: its search against the plain one at the same DPS. Such
 * listings can carry other good mods too, so the difference is an upper estimate. The default takes
 * the LOW end of the search with the mod, and the measured difference is the top of the range.
 */
export function sideAdds(prices: BowPrices, search: string): SideMod["adds"] {
  return dpsSteps(prices).flatMap(({ at, quote: plain }) => {
    const found = prices.get(`rare-${at}-${search}`)?.quote;
    if (found?.status !== "priced" || plain.status !== "priced") return [];
    const over = (a: number, b: number): number => Math.max(0, a - b);
    return [{ at, low: over(found.low, plain.high), value: over(found.low, plain.value), high: over(found.value, plain.value) }];
  });
}

/** Every search for finished rares, with or without one more mod. */
export const finishedSearches = (prices: BowPrices): FinishedSearch[] => [
  ...dpsSteps(prices).map(({ at, quote }) => ({ id: `rare-${at}`, label: `rare bow, ${at}+ physical DPS`, at, side: null, quote })),
  ...BOW_SIDE_MODS.flatMap((m) => [...prices].flatMap(([id, { quote }]) => {
    const at = new RegExp(`^rare-(\\d+)-${m.search}$`).exec(id)?.[1];
    return at ? [{ id, label: `rare bow, ${at}+ physical DPS with ${m.label}`, at: Number(at), side: m.id, quote }] : [];
  })),
];

export const bowSideMods = (cat: CraftCatalog, prices: BowPrices): SideMod[] =>
  BOW_SIDE_MODS.map((m) => ({ id: m.id, label: m.label, modIds: bowSideModIds(cat, m), adds: sideAdds(prices, m.search) }));

export function bowRune(prices: MaterialPrices): Rune {
  const { known, unknown } = costOf(prices, BOW_RUNE.materials);
  if (unknown.length > 0) throw new Error(`no price for ${unknown.join(", ")}`);
  return { physicalPct: BOW_RUNE.physicalPct, cost: known, materials: BOW_RUNE.materials };
}
