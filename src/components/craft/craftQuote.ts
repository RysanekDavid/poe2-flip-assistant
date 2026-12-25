import { z } from "zod/v3";
import { evOf, MONEY_UNITS, moneyToDiv, type MoneyRates, type TryQuote } from "../../core/craftBudget";
import { computeMargin, GATE_FLAGGED_MIN_RESULT_TOTAL, legGateReasons, RETURN_FLAG_MULTIPLE } from "../../core/craftValuation";
import { recipeCost } from "./cost/recipeCost";
import type { RecipeView } from "./craftView";

/** One recipe's price per attempt: the scan first, the player's own price only where it has none. */

export const moneySchema = z.object({ amount: z.number().positive().finite(), unit: z.enum(MONEY_UNITS) });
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
  quote: TryQuote | null; // null until all of the above are priced
  evDiv: number | null;
  own: Record<ManualLeg, boolean>; // which legs use the player's price
  missing: string[]; // what still has no price
  held: string[]; // why the prices may not be ranked
  trusted: boolean;
}

/** The scan's materials when its EV used them, else today's prices; null while one has no price. */
function materialsOf(r: RecipeView): number | null {
  if (r.report?.status === "ok") return r.report.materialsDiv;
  if (r.liveMaterials.some((l) => l.totalDiv == null)) return null;
  return r.liveMaterials.reduce((sum, l) => sum + (l.totalDiv ?? 0), 0);
}

/**
 * With an own price the server gate only says "not priced", so its checks are applied here to the
 * parts that were scanned, plus an age limit on what was typed. A typed sale price is the player's
 * own claim: the "return too good to be true" check covers scanned sales only.
 */
function heldOwn(r: RecipeView, quote: TryQuote | null, own: Record<ManualLeg, boolean>, manual: ManualPrices, nowMs: number): string[] {
  const { base = null, result = null } = r.report ?? {};
  const tooOld = (leg: ManualLeg): boolean => own[leg] && nowMs - (manual[leg]?.at ?? 0) > OWN_PRICE_MAX_AGE_MS;
  const flagged = quote != null && computeMargin(quote.baseDiv, quote.saleDiv, quote.materialsDiv, quote.hitRate).returnFlagged;
  return [
    ...(base ? legGateReasons("base", base) : []),
    ...(result ? legGateReasons("result", result) : []),
    ...(result && r.report?.valuation !== "comparable-result" ? ["the scanned sale price waits for a rescan"] : []),
    ...(result && flagged && result.total < GATE_FLAGGED_MIN_RESULT_TOTAL ? [`return >${RETURN_FLAG_MULTIPLE}× cost on only ${result.total} listings`] : []),
    ...((base || result) && r.scanStale ? ["the scanned price is old"] : []),
    ...(tooOld("base") || tooOld("sale") ? ["your own price is over 3 days old: enter it again"] : []),
    ...(r.liveMaterials.some((l) => (l.ageMin ?? 0) > MATERIALS_MAX_AGE_MIN) ? ["material prices are over a day old"] : []),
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
  const materialsDiv = materialsOf(r);
  const hitRate = r.report?.hitRate ?? r.provenance.hitRate.effective;
  const missing = [
    ...(baseDiv == null ? ["base"] : []),
    ...(materialsDiv == null ? ["materials"] : []),
    ...(saleDiv == null ? ["sale price"] : []),
    ...(hitRate > 0 ? [] : ["hit rate"]),
  ];
  const priced = baseDiv != null && materialsDiv != null && saleDiv != null && hitRate > 0 && baseDiv + materialsDiv > 0;
  // the figure the recipe list compares with the budget, so both agree on what is affordable
  const entryDiv = recipeCost(r, ownBase).knownDiv ?? 0;
  const quote = priced ? { baseDiv, materialsDiv, entryDiv, saleDiv, hitRate, basesListed: r.report?.base?.total ?? null } : null;
  const held = own.base || own.sale ? heldOwn(r, quote, own, manual, nowMs) : r.gate.ok ? [] : r.gate.reasons;
  return { key: r.key, recipe: r, baseDiv, materialsDiv, saleDiv, quote, evDiv: quote && evOf(quote), own, missing, held, trusted: held.length === 0 };
}
