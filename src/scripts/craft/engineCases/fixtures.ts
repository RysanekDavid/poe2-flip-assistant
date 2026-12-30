import assert from "node:assert/strict";
import { comboFor, CRAFT_CATALOG_SCHEMA_VERSION, type CatalogMod, type CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { assumedPrice, type EngineQuote, type MaterialPrices } from "../../../core/craft/engine/prices";
import { defineTarget, type TargetSpec } from "../../../core/craft/engine/target";
import { classWeights, parseWeightTable, WEIGHT_TABLE_VERSION, type ClassWeights, type WeightTable } from "../../../core/craft/engine/weights";
import type { PriceStep } from "../../../core/craft/pricing/steps";
import { PriceQuoteSchema, unknownPrice, type PriceQuote } from "../../../core/craft/pricing/contract";

/** Made-up inputs for the engine tests. No number here is a real modifier weight or a real price. */

export const LEAGUE = "Test League";

export function near(actual: number, expected: number, what: string, tolerance = 1e-6): void {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${what}: ${actual} is not ${expected}`);
}

/** Every tier of a base in even steps, top tier rarest: obviously not a measurement. */
export function syntheticTable(cat: CraftCatalog, itemClass: string, base: string): WeightTable {
  const combo = comboFor(cat, itemClass, base);
  assert.ok(combo, `${base} is in the catalog`);
  const mods = [...Object.values(combo.prefix), ...Object.values(combo.suffix)].flatMap((tiers) =>
    Object.keys(tiers).map((id, i, all) => [id, { weight: 100 * (all.length - i), inferred: false }] as const));
  return parseWeightTable({ schemaVersion: WEIGHT_TABLE_VERSION, kind: "synthetic", source: "made up for tests", sourceDate: "2000-01-01", licence: "none needed", classes: [{ itemClass, patch: "test", mods: Object.fromEntries(mods) }] });
}

export const syntheticWeights = (cat: CraftCatalog, itemClass: string, base: string): ClassWeights => classWeights(syntheticTable(cat, itemClass, base), itemClass);

/** Prices by id; everything else is unknown, or costs `others`. */
export function testPrices(known: Readonly<Record<string, number>>, others?: number): MaterialPrices {
  const quotes = new Map<string, EngineQuote>(Object.entries(known).map(([id, v]) => [id, assumedPrice(v, "test")]));
  return { quote: (id) => quotes.get(id) ?? (others == null ? unknownPrice(LEAGUE, `${id} has no test price`) : assumedPrice(others, "test")) };
}

/** "At least this much physical DPS" asks, in the shape the price service measures them. */
export const priceSteps = (asks: ReadonlyArray<readonly [number, number]>): Array<PriceStep<PriceQuote>> => asks.map(([at, value]) => ({
  at,
  quote: PriceQuoteSchema.parse({ status: "priced", league: LEAGUE, value, low: value, high: value, sellers: null, matched: null, depth: null, kind: "trade", source: "ninja", capturedAt: 1, confidence: "low", reason: "made up", queryUrl: null }),
}));

export const priced = (value: number): EngineQuote => assumedPrice(value, "test");
export const unpriced = (what: string): EngineQuote => unknownPrice(LEAGUE, what);

/* The toy bow: one prefix family that matters, one that does not, no suffixes. Of 1,000 parts the
 * wanted tier is 100, its low tier 300, junk 600, so one roll hits exactly one time in ten. */

const toyMod = (family: string, level: number): CatalogMod => ({ text: `${family} ${level}`, name: "", family, groups: [family], tags: [], side: "prefix", domain: "item", level, craftedOnly: false, stats: [] });

export const TOY_CATALOG: CraftCatalog = {
  schemaVersion: CRAFT_CATALOG_SCHEMA_VERSION,
  sourceSha256: "0".repeat(64),
  repoeVersion: "test",
  gameDataPatch: "test",
  mods: { ToyKeyLow: toyMod("ToyKey", 1), ToyKeyTop: toyMod("ToyKey", 75), ToyJunk: toyMod("ToyJunk", 1) },
  classes: { Bows: { toy: { bases: ["Toy Bow"], prefix: { ToyKey: { ToyKeyLow: 1, ToyKeyTop: 75 }, ToyJunk: { ToyJunk: 1 } }, suffix: {}, desecrated: {} } } },
  bases: { "Toy Bow": { id: "toy", itemClass: "Bows", tags: ["toy"], ambiguous: false, implicits: [] } },
};

export const TOY_WEIGHTS: ClassWeights = {
  itemClass: "Bows", source: "made up", patch: "test", kind: "synthetic", inferred: () => false,
  weightOf: (id) => ({ ToyKeyLow: 300, ToyKeyTop: 100, ToyJunk: 600 })[id] ?? null,
};

/** `junk`: the common mod is worth something too. `rare`: the finished item is a rare, not the magic base. */
export function toyTarget({ junk = false, rare = false }: { junk?: boolean; rare?: boolean } = {}): TargetSpec {
  return defineTarget({
    id: "toy", label: "Toy", itemClass: "Bows", base: "Toy Bow", ilvl: 82, whittleSplit: 1,
    classes: [
      { id: "k", label: "wanted", role: "key", side: "prefix", families: ["ToyKey"], minLevel: 75 },
      ...(junk ? [{ id: "j", label: "second best", role: "accepted" as const, side: "prefix" as const, families: ["ToyJunk"] }] : []),
    ],
    results: [
      { id: "hit", label: "wanted mod", grade: 2, rarity: rare ? "R" : "M", full: true, needs: [{ anyOf: ["k"] }] },
      ...(junk ? [{ id: "lesser", label: "second best mod", grade: 1, rarity: "M" as const, needs: [{ anyOf: ["j"] }] }] : []),
    ],
    evidence: ["made up"],
  });
}
