import { BASE_PERCENTILE, computeMargin, computeNearMiss } from "./craftValuation";
import { withoutMargin } from "./craftReprice";
import type { CraftRecipe, LegReport, RecipeMarginReport } from "./craftRecipes";
import type { MaterialPrice } from "../db/craftQueries";
import type { ExchangeRates } from "./priceEngine";
import { priceLeg, priceMaterials, tryLeg, isFailure, type LegContext } from "./craftLegPricing";
import { priceResultLeg } from "./craftResultValuation";
import { provenanceFor } from "./craftProvenanceData";
import { effectiveHitRate, type AttemptStats } from "./craftProvenance/calibration";

/**
 * Craft-margin maths: one recipe's legs priced and turned into EV per attempt
 *   EV = hitRate × result median − base − materials.
 * NOTHING SCHEDULES OR SHOWS THIS. The curated hit rates mix different meanings and a miss is
 * valued at 0, so its figures were wrong; the module stays until the rebuilt engine replaces it.
 */

/** A scan outcome: the report plus whether its failure was only transient. */
export interface ScanOutcome {
  report: RecipeMarginReport;
  transient: boolean;
}

/**
 * EV + near-miss for two priced legs. An engine bug (a comparable leg without a band, a near-miss
 * on a zero median) becomes a leg-failed report naming the error instead of an exception, so one
 * bad recipe can't abort a manual sweep of all of them; it is not transient (a rescan won't fix
 * a bug), so the visible failure replaces the stored report.
 */
export function assembleReport(shell: RecipeMarginReport, base: LegReport, result: LegReport): ScanOutcome {
  try {
    const { evDiv, marginPct, returnFlagged } = computeMargin(base.priceDiv, result.priceDiv, shell.materialsDiv, shell.hitRate);
    if (!result.band) throw new Error("comparable result leg has no band");
    // a measured 0% (20+ logged bricks, no hit) has no break-even price; EV = −cost says it all
    const nearMiss = shell.hitRate > 0 ? computeNearMiss(base.priceDiv, result.band, shell.materialsDiv, shell.hitRate, { base, result }) : null;
    return { report: { ...shell, base, result, evDiv, marginPct, returnFlagged, nearMiss }, transient: false };
  } catch (e) {
    const error = `${shell.key}: engine error — ${e instanceof Error ? e.message : String(e)}`;
    console.error(`[craft-margin] ${error}`);
    return { report: { ...shell, status: "leg-failed", base, result, error }, transient: false };
  }
}

/** The scan's side of withoutMargin: a recipe with an unstated material count never gets an EV. */
export function blockUnknownCost(recipe: CraftRecipe, outcome: ScanOutcome): ScanOutcome {
  const report = withoutMargin(outcome.report, recipe.materials.filter((m) => m.countUnknown).map((m) => m.material.label));
  return report === outcome.report ? outcome : { report, transient: false };
}

/** Build a full report for one recipe: materials (free) → rates → both legs (live) → EV +
 *  near-miss. Market, transport and engine failures all become a report; only a rejected cookie
 *  (TradeAuthError) throws, so nothing is persisted over the stored reports. Each leg
 *  is priced independently, so a base that cleared the floor stays in the report (and can
 *  prefill attempt costs) even when the result leg failed. */
export async function buildReport(recipe: CraftRecipe, scan: ScanContext, prices: Map<string, MaterialPrice>): Promise<ScanOutcome> {
  const { lines, missing } = priceMaterials(recipe, prices);
  const materialsDiv = lines.reduce((s, l) => s + (l.totalDiv ?? 0), 0);
  // logged attempts pull the curated rate toward what players hit (calibration.ts shrinkage)
  const hit = effectiveHitRate(recipe, provenanceFor(recipe.key), scan.attemptStats.get(recipe.key));
  const shell: RecipeMarginReport = {
    key: recipe.key,
    status: "ok",
    base: null,
    result: null,
    materials: lines,
    materialsDiv,
    hitRate: hit.effective,
    hitRateBasis: hit.basis,
    hitRateN: hit.n,
    evDiv: 0,
    marginPct: 0,
    error: null,
    valuation: "comparable-result",
    returnFlagged: false,
    nearMiss: null,
  };
  if (missing.length > 0) {
    const error = `no price for: ${missing.join(", ")} — add to a fetched ninja category or set manualPriceDiv`;
    return { report: { ...shell, status: "missing-materials", error }, transient: false };
  }
  // Checked before either leg: without rates the result can't be valued, so pricing the base
  // would spend 1 search + 4 fetches on a report that is thrown away (the previous one is kept).
  if (!scan.rates) {
    return { report: { ...shell, status: "leg-failed", error: "no exchange rates — legs not priced this tick" }, transient: true };
  }
  const ctx: LegContext = { ...scan, rates: scan.rates };
  const base = await tryLeg(() => priceLeg(recipe.base, BASE_PERCENTILE, ctx));
  const result = await tryLeg(() => priceResultLeg(recipe.result, ctx));
  if (isFailure(base) || isFailure(result)) {
    const failures = [base, result].filter(isFailure);
    const report: RecipeMarginReport = {
      ...shell,
      status: "leg-failed",
      base: isFailure(base) ? null : base,
      result: isFailure(result) ? null : result,
      error: failures.map((f) => f.error).join(" | "),
    };
    return { report, transient: failures.some((f) => f.transient) };
  }
  return blockUnknownCost(recipe, assembleReport(shell, base, result));
}

/** A LegContext before the rates check: rates may be null (no source answered). */
export type ScanContext = Omit<LegContext, "rates"> & { rates: ExchangeRates | null; attemptStats: ReadonlyMap<string, AttemptStats> };
