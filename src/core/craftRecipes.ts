import { z } from "zod/v3";
import type { CraftMaterial } from "./craftMaterials";
import type { RecipePreview } from "./craftPreview/schema";
import type { Rarity } from "../lib/tradeLink";
import { HIT_RATE_BASES } from "./craftProvenance/schema";

/**
 * Curated craft recipes. The margin engine's EV per attempt
 *   (hitRate × result-comparable-median − base cost − material cost)
 * is computed by no running code and shown nowhere until it is rebuilt: its inputs were wrong.
 *
 * These are DELIBERATELY approximate — PoE2 craft mechanics shift patch to patch and the exact
 * omen/essence/quantity for each hit is a moving target. Every leg and material carries a `note`
 * caveat surfaced in the UI so the numbers read as an estimate, never a guarantee. A domain
 * expert refines the recipe data; the engine + itemization are the durable part.
 */

/** Trade catalog group a stat spec searches. "fractured"/"desecrated"/"crafted" search the flagged
 *  twin itself (a fractured +3 is a different product from a plain +3; a liquid-emotion jewel mod
 *  only ever exists as a Crafted modifier); unset = explicit first. */
export type StatGroup = "explicit" | "fractured" | "pseudo" | "desecrated" | "crafted";

/** One target/searched mod on a leg. `text` is the trade catalog template ('#' for the roll). */
export interface RecipeStatSpec {
  text: string;
  min?: number; // lower bound of the sellable tier (result legs) / the buy requirement (base legs)
  max?: number; // upper bound, for counters ("# Suffix Modifiers" at most 1 = two open suffixes)
  group?: StatGroup;
  // Result legs only: 1 = defines the archetype (kept when the comparable search is relaxed),
  // 2 = support mod that narrows the strict search and is dropped when that search is too thin.
  // Unset = 1.
  tier?: 1 | 2;
}

/** A leg to price via a live trade2 search — either the base you buy or the finished item you sell. */
export interface RecipeLegSpec {
  label: string;
  name?: string; // unique item name, e.g. "Rathpith Globe" (unique-gamble recipes)
  type?: string; // base type name, e.g. "Time-Lost Sapphire"
  category?: string; // trade2 category, e.g. "weapon.bow" (when no single base type applies)
  rarity?: Rarity;
  ilvlMin?: number;
  // Upper item-level bound: an ilvl-80 wand is a different product from an 81+ one (it cannot roll the
  // ilvl-81 tiers, so later Whittles stay predictable) — set only where the craft depends on it.
  ilvlMax?: number;
  pdpsMin?: number; // weapon result legs are valued by physical DPS, not just mods
  esMin?: number; // armour legs: select ES (caster) bases
  evMin?: number; // armour legs: select evasion (attack) bases
  arMin?: number; // armour legs: total Armour floor (a Shield Wall shield is valued by its armour)
  // Absolute ask floor for this leg in EXALTS (converted at scan-time rates). Unset = the default
  // ABS_FLOOR_DIV (0.05 Div); set ONLY for legs whose honest price is ~1 exalt (cheap putrefaction
  // / plain rare bases), or they never price.
  minAskEx?: number;
  corrupted?: boolean | "any"; // default false; "any" = don't filter (vaal-gamble outputs mix both)
  stats: RecipeStatSpec[];
  note: string; // approximation caveat shown in the UI
}

/** One itemized material input. `qtyPerAttempt` is the EXPECTED quantity incl. probabilistic re-tries. */
export interface RecipeMaterialLine {
  material: CraftMaterial;
  qtyPerAttempt: number;
  manualPriceDiv?: number; // static fallback until the ninja category flows (source → "manual")
  // No source states how many this takes: qtyPerAttempt is only a floor, so the recipe's cost is
  // "at least" and its report is never ranked or alerted (status "unknown-cost").
  countUnknown?: boolean;
  note?: string;
}

/**
 * A step to return to after a failure: the phase by its exact title and a 1-based step inside it
 * (default 1). It may name the failing step itself ("slam again"). craftRetry.ts resolves it to
 * the session's flat step index; one that doesn't resolve throws when RECIPES loads below (and
 * testCraftRetry fails on it).
 */
export interface RetryRef {
  phase: string;
  step?: number;
}

/**
 * One step of the craft playbook. `mats` lists the materials touched in the step so the UI can
 * show live prices inline; `warning` marks the get-this-wrong-and-it-bricks checks; `onFail`
 * says what to do when the step doesn't proc (discard base, sell as-is, continue anyway…).
 */
export interface GuideStep {
  do: string;
  why?: string;
  mats?: CraftMaterial[];
  warning?: string;
  onFail?: string;
  // Set exactly when `onFail` sends the player back to an earlier (or this) step — the failure
  // panel turns it into a one-click jump.
  retryFrom?: RetryRef;
  pick?: string[]; // at reveal/unveil steps: the exact mods to look for, best first
  check?: string; // what the item must look like after this step — the player's verification
  // Set when a step's mechanic could NOT be confirmed against the KB / RePoE catalog. The UI must
  // render it as a visible badge — an unconfirmed step is kept for the player to test cheaply,
  // never presented with the same authority as a verified one.
  unverified?: string;
}

export interface GuidePhase {
  title: string;
  steps: GuideStep[];
}

/** The full how-to for a recipe: what to buy, what to aim for, phase-by-phase, brick handling. */
export interface CraftGuide {
  goal: string; // what the finished item must look like to sell
  shopping: string; // exactly what base to buy — and what to avoid
  marketCheck: string; // the go/no-go price check before spending anything
  phases: GuidePhase[];
  brick: string; // when to stop / what a failed attempt is still worth
}

/** Item domain a recipe belongs to — each domain gets its own crafting window in the UI,
 *  because the procedures (and the player's mental model) differ per item class. */
export type CraftDomain = "jewel" | "weapon" | "jewellery" | "armour";

/**
 * Why a recipe exists. "sell" recipes are priced by the margin scanner; "use" recipes make gear for
 * your own character, so a margin would be meaningless — they are never scanned (no trade2 budget
 * spent) and the Craft tab labels them instead of showing an EV.
 */
export const CRAFT_PURPOSES = ["sell", "use"] as const;
export type CraftPurpose = (typeof CRAFT_PURPOSES)[number];

export interface CraftRecipe {
  key: string;
  label: string;
  domain: CraftDomain;
  purpose?: CraftPurpose; // unset = "sell"
  heroIcon?: string; // static poecdn art override for the recipe card (else live comparable art)
  // where the method came from lives in craftProvenanceData.ts (provenanceFor(key))
  base: RecipeLegSpec;
  result: RecipeLegSpec;
  materials: RecipeMaterialLine[];
  hitRate: number; // 0..1 curated probability of a sellable result; calibration.ts shrinks logged attempts toward it ((hits + 20·hitRate) ÷ (n + 20))
  guide: CraftGuide;
  preview: RecipePreview; // the item through the craft — required, no recipe ships without one (testCraftPreview)
}

// Report types are zod schemas (not bare interfaces) because reports are persisted as JSON and
// re-read across code versions — an old row that no longer matches the shape must be rejected,
// not blindly cast. Types are inferred from the schemas so the two can never drift.

/** Per-material line in a computed margin report. */
export const MaterialReportLineSchema = z.object({
  id: z.string(),
  label: z.string(),
  qty: z.number(),
  unitDiv: z.number().nullable(),
  totalDiv: z.number().nullable(),
  source: z.enum(["ninja", "manual"]),
  ageMin: z.number().nullable(),
  // no source states how many it takes (RecipeMaterialLine.countUnknown): qty and total are only a floor
  countUnknown: z.literal(true).optional(),
});
export type MaterialReportLine = z.infer<typeof MaterialReportLineSchema>;

/** One priced leg (base or result) in a computed margin report. */
export const LegReportSchema = z.object({
  priceDiv: z.number(),
  samples: z.number(), // post-outlier-filter comparable count (confidence)
  total: z.number(),
  searchUrl: z.string(),
  outliersDropped: z.number(), // bait listings discarded before valuation
  unresolvedStats: z.array(z.string()), // target mod texts the catalog couldn't resolve (search widened)
  icon: z.string().nullable().catch(null), // item art from a live comparable (catch: pre-icon rows parse as null)
  // Floor-percentile provenance (craftValuation). Defaults let reports written before the
  // valuation rework still parse; those carry valuation "legacy-cheapest" and never pass rankGate.
  floorDiv: z.number().nullable().default(null), // ask floor applied (Div)
  percentile: z.number().nullable().default(null), // which percentile of floor-passing asks priced the leg
  sampled: z.number().nullable().default(null), // listings fetched for this leg
  // Result legs are valued from finished-item comparables (craftResultValuation); base legs keep
  // the floor percentile. Defaults let rows written before the comparable rework still parse.
  method: z.enum(["floor-percentile", "comparable-median"]).default("floor-percentile"),
  band: z.object({ p25: z.number(), p50: z.number(), p75: z.number() }).nullable().default(null), // kept comparables
  relaxed: z.boolean().default(false), // strict search too thin → priced on tier-1 stats only
  unrated: z.number().default(0), // comparables priced in currencies outside the rates ladder
});
export type LegReport = z.infer<typeof LegReportSchema>;

/** How far a priced recipe is from profit — computed for every report whose base AND result
 *  priced, so a list with no pick still says which craft is closest and what it would need. */
export const NearMissSchema = z.object({
  costDiv: z.number(), // base + materials per attempt
  resultMedianDiv: z.number(), // trimmed median of the ≤20 CHEAPEST instant-buyout result comparables
  resultBandDiv: z.object({ lo: z.number(), hi: z.number() }), // p25..p75 of the kept comparables
  evDiv: z.number(), // hitRate × median − cost
  evLowDiv: z.number(), // hitRate × p25 − cost: the pessimistic sale
  breakEvenHitRate: z.number(), // cost / median
  modelHitRate: z.number(), // the curated estimate
  hitRateGap: z.number(), // breakEven − model (> 0 = the model hit rate is short of break-even)
  resultNeededDiv: z.number(), // cost / hitRate: what a hit must sell for to break even
  gapDiv: z.number(), // max(0, −evDiv)
  confidence: z.enum(["high", "medium", "low"]),
});

export const RecipeMarginReportSchema = z.object({
  key: z.string(),
  status: z.enum(["ok", "missing-materials", "leg-failed", "unknown-cost"]),
  base: LegReportSchema.nullable(),
  result: LegReportSchema.nullable(),
  materials: z.array(MaterialReportLineSchema),
  materialsDiv: z.number(),
  hitRate: z.number(),
  evDiv: z.number(), // hitRate × result − base − materials
  marginPct: z.number(), // ev / (base + materials) × 100
  error: z.string().nullable(),
  // "comparable-result" = result leg valued from finished-item comparables; anything older is
  // legacy for ranking purposes (rankGate) until the recipe is rescanned.
  valuation: z.enum(["legacy-cheapest", "floor-percentile", "comparable-result"]).default("legacy-cheapest"),
  returnFlagged: z.boolean().default(false), // hitRate × result > RETURN_FLAG_MULTIPLE × cost — verify the result leg
  nearMiss: NearMissSchema.nullable().default(null),
  // What `hitRate` rested on at scan time (calibration.ts), so the card never pairs this scan's rate
  // with a later basis. Rows written before provenance parse as an unlabeled estimate.
  hitRateBasis: z.enum(HIT_RATE_BASES).default("unknown"),
  hitRateN: z.number().nonnegative().default(0), // pooled closed attempts behind a measured rate
});
export type RecipeMarginReport = z.infer<typeof RecipeMarginReportSchema>;
export type NearMiss = z.infer<typeof NearMissSchema>;

import { RECIPES as CORE_RECIPES } from "./craftRecipeData";
import { RECIPES_2 } from "./craftRecipeData2";
import { RECIPES_4 } from "./craftRecipeData4";
import { RECIPES_5 } from "./craftRecipeData5";
import { RECIPES_6 } from "./craftRecipeData6";
import { RECIPES_7 } from "./craftRecipeData7";
import { RECIPES_8 } from "./craftRecipeData8";
import { RECIPES_9 } from "./craftRecipeData9";
import { RECIPES_10 } from "./craftRecipeData10";
import { RECIPES_11 } from "./craftRecipeData11";
import { RECIPES_12 } from "./craftRecipeData12";
import { assertGuideRetryRefs } from "./craftRetry";

/** All curated recipes — the original batch (craftRecipeData), the creator-video batch
 *  (craftRecipeData2), the 2026-09-30 expansion
 *  (craftRecipeData4 armour/weapons, craftRecipeData5 jewellery/jewel) and its second wave
 *  (craftRecipeData6 armour/weapons, craftRecipeData7 jewellery), the 2026-10-01 creator-video wave
 *  (craftRecipeData8 weapons, craftRecipeData9 armour/jewellery/jewel) and the 1.0 Deadeye wave
 *  (craftRecipeData10), split across data files to respect the 500-line cap. */
export const RECIPES: CraftRecipe[] = [
  ...CORE_RECIPES,
  ...RECIPES_2,
  ...RECIPES_4,
  ...RECIPES_5,
  ...RECIPES_6,
  ...RECIPES_7,
  ...RECIPES_8,
  ...RECIPES_9,
  ...RECIPES_10,
  ...RECIPES_11,
  ...RECIPES_12,
];

export function recipePurpose(r: Pick<CraftRecipe, "purpose">): CraftPurpose {
  return r.purpose ?? "sell";
}

/**
 * Taken off the listing on 2026-12-29 and 2026-12-30: their route or economics are wrong. The
 * definitions stay so that attempts players logged on them keep their names. The three bows spend the
 * crafted slot on flat damage or crit, while most worn bows have +2 to Level of all Attack Skills there.
 */
export const WITHDRAWN_RECIPE_KEYS: ReadonlySet<string> = new Set([
  "bow_amanamu",
  "boots_es_ms_spirit_fracture",
  "amulet_plus4_breach_quality",
  "bow_abrasion_desecrated_prefix",
  "bow_seeking_desecrated_prefix",
]);

/** The recipes the Craft tab lists and new attempts can be logged on. */
export const LISTED_RECIPES: readonly CraftRecipe[] = RECIPES.filter((r) => !WITHDRAWN_RECIPE_KEYS.has(r.key));

/** The recipes the margin engine can price: every craft-to-sell one. */
export const SCANNED_RECIPES: readonly CraftRecipe[] = RECIPES.filter((r) => recipePurpose(r) === "sell");

// A broken retry jump is a data bug: stop server boot / CI here, not a player's craft mid-session.
for (const r of RECIPES) assertGuideRetryRefs(r.key, r.guide);
