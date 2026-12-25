import { z } from "zod/v3";
import { evOf, MONEY_UNITS, moneyToDiv, type MoneyRates, type TryQuote } from "../../core/craftBudgetPick";
import { computeMargin, GATE_FLAGGED_MIN_RESULT_TOTAL, legGateReasons, RETURN_FLAG_MULTIPLE } from "../../core/craftValuation";
import type { EntryCost } from "../../core/craftCostTier";
import { recipeCost } from "./cost/recipeCost";
import { materialsTotal, type RecipeView } from "./craftView";

/**
 * One recipe's price per attempt: base and sale from the scan, the player's own price only where it
 * has none, materials always at today's exchange prices. Every number the Craft tab shows for a recipe
 * comes from here, so its panels cannot disagree.
 */

const moneySchema = z.object({ amount: z.number().positive().finite(), unit: z.enum(MONEY_UNITS) });
const manualPriceSchema = moneySchema.extend({ at: z.number().int().nonnegative() }); // epoch ms it was typed
export const manualPricesSchema = z.object({ base: manualPriceSchema.optional(), sale: manualPriceSchema.optional() });
export type ManualPrices = z.infer<typeof manualPricesSchema>;
export type ManualLeg = keyof ManualPrices;

const HOUR_MS = 3_600_000;
/** A typed price can hide behind a scanned one for weeks and come back when that scan fails. */
export const OWN_PRICE_MAX_AGE_MS = 72 * HOUR_MS;
/** Exchange prices refresh about hourly; a day without one means the feed is down. */
const MATERIALS_MAX_AGE_MIN = 24 * 60;

export interface RecipeQuote {
  key: string;
  recipe: RecipeView;
  baseDiv: number | null;
  materialsDiv: number | null;
  saleDiv: number | null;
  cost: EntryCost; // one try in whole orbs, for the cost level and the budget
  quote: TryQuote | null; // null until all of the above are priced
  evDiv: number | null;
  own: Record<ManualLeg, boolean>; // which legs use the player's price
  missing: string[]; // what still has no price
  held: string[]; // why the prices may not be ranked
  trusted: boolean;
}

const expired = (price: ManualPrices[ManualLeg], nowMs: number): boolean => price != null && nowMs - price.at > OWN_PRICE_MAX_AGE_MS;

/**
 * With an own price the server gate only says "not priced", so its checks are applied here to the
 * parts that were scanned, plus an age limit on what was typed. A typed sale price is the player's
 * own claim: the "return too good to be true" check covers scanned sales only.
 */
function heldOwn(r: RecipeView, quote: TryQuote | null, own: Record<ManualLeg, boolean>, manual: ManualPrices, nowMs: number): string[] {
  const { base = null, result = null } = r.report ?? {};
  const flagged = quote != null && computeMargin(quote.baseDiv, quote.saleDiv, quote.materialsDiv, quote.hitRate).returnFlagged;
  return [
    ...(base ? legGateReasons("base", base) : []),
    ...(result ? legGateReasons("result", result) : []),
    ...(result && r.report?.valuation !== "comparable-result" ? ["the scanned sale price waits for a rescan"] : []),
    ...(result && flagged && result.total < GATE_FLAGGED_MIN_RESULT_TOTAL ? [`return >${RETURN_FLAG_MULTIPLE}× cost on only ${result.total} listings`] : []),
    ...((base || result) && r.scanStale ? ["the scanned price is old"] : []),
    ...((own.base && expired(manual.base, nowMs)) || (own.sale && expired(manual.sale, nowMs)) ? ["your own price is over 3 days old: enter it again"] : []),
  ];
}

export function quoteRecipe(r: RecipeView, manual: ManualPrices = {}, rates: MoneyRates, nowMs: number): RecipeQuote {
  const scannedBase = r.report?.base?.priceDiv ?? null;
  const scannedSale = r.report?.result?.priceDiv ?? null;
  const ownBase = scannedBase == null && manual.base ? moneyToDiv(manual.base, rates) : null;
  const ownSale = scannedSale == null && manual.sale ? moneyToDiv(manual.sale, rates) : null;
  const own = { base: ownBase != null, sale: ownSale != null };
  const baseDiv = scannedBase ?? ownBase;
  const saleDiv = scannedSale ?? ownSale;
  const materialsDiv = materialsTotal(r);
  const hitRate = r.report?.hitRate ?? r.provenance.hitRate.effective;
  const missing = [
    ...(baseDiv == null ? ["base"] : []),
    ...(materialsDiv == null ? ["materials"] : []),
    ...(saleDiv == null ? ["sale price"] : []),
    ...(hitRate > 0 ? [] : ["hit rate"]),
  ];
  const priced = baseDiv != null && materialsDiv != null && saleDiv != null && hitRate > 0 && baseDiv + materialsDiv > 0;
  // an expired own price must not pass as a known cost
  const cost = recipeCost(r, expired(manual.base, nowMs) ? null : ownBase);
  const entryDiv = cost.knownDiv ?? 0;
  const quote = priced ? { baseDiv, materialsDiv, entryDiv, saleDiv, hitRate, basesListed: r.report?.base?.total ?? null } : null;
  const held = [
    ...(own.base || own.sale ? heldOwn(r, quote, own, manual, nowMs) : r.gate.ok ? [] : r.gate.reasons),
    ...(r.liveMaterials.some((l) => (l.ageMin ?? 0) > MATERIALS_MAX_AGE_MIN) ? ["material prices are over a day old"] : []),
  ];
  // many logged bricks and no hit measure 0%: no odds to quote, but the loss per attempt is known
  const neverHits = r.report != null && hitRate === 0 && baseDiv != null && materialsDiv != null;
  const evDiv = quote ? evOf(quote) : neverHits ? -(baseDiv + materialsDiv) : null;
  return { key: r.key, recipe: r, baseDiv, materialsDiv, saleDiv, cost, quote, evDiv, own, missing, held, trusted: held.length === 0 };
}

/** Only a non-negative EV on prices that may be ranked is an offer; everything else is "Review". */
export const isCraftable = (q: Pick<RecipeQuote, "trusted" | "evDiv">): boolean => q.trusted && q.evDiv != null && q.evDiv >= 0;
