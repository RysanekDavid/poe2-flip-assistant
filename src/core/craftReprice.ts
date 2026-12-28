import type { RecipeMarginReport } from "./craftRecipes";

/**
 * A priced report whose bill is only a floor: a margin against a floor overstates the profit, so the
 * legs stay and no EV is published.
 */
export function withoutMargin(report: RecipeMarginReport, labels: readonly string[]): RecipeMarginReport {
  if (labels.length === 0 || report.status !== "ok" || !report.base) return report;
  const floor = (report.base.priceDiv + report.materialsDiv).toFixed(1);
  const error = `cost is at least ${floor} div (base + materials): no source states the count of ${labels.join(", ")}, so no EV is computed and it is not ranked`;
  return { ...report, status: "unknown-cost", evDiv: 0, marginPct: 0, returnFlagged: false, nearMiss: null, error };
}
