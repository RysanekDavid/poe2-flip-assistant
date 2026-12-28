import type { MaterialReportLine, RecipeMarginReport } from "./craftRecipes";
import { computeMargin, computeNearMiss } from "./craftValuation";

/**
 * A stored scan at today's material prices (pure). The legs of a scan are hours old by design, but
 * material prices refresh hourly and are shown live beside it: ranking on the scan's own copy would
 * recommend a craft whose materials have since made it a loss.
 */

/** Exchange prices refresh about hourly; a day without one means the feed is down. */
const MATERIALS_MAX_AGE_MIN = 24 * 60;

/** Why today's material prices may not drive a ranking; empty when they may. */
export const materialsHeld = (lines: readonly MaterialReportLine[]): string[] =>
  lines.some((l) => (l.ageMin ?? 0) > MATERIALS_MAX_AGE_MIN) ? ["material prices are over a day old"] : [];

/** The labels of materials whose count nobody states: with one of them every total is only a floor. */
export const uncounted = (lines: readonly MaterialReportLine[]): string[] => lines.filter((l) => l.countUnknown).map((l) => l.label);

/**
 * A priced report whose bill is only a floor: a margin against a floor overstates the profit, so the
 * legs stay and no EV is published. Applied to new scans and again on every read, because a report
 * stored before the recipe was marked still says "ok".
 */
export function withoutMargin(report: RecipeMarginReport, labels: readonly string[]): RecipeMarginReport {
  if (labels.length === 0 || report.status !== "ok" || !report.base) return report;
  const floor = (report.base.priceDiv + report.materialsDiv).toFixed(1);
  const error = `cost is at least ${floor} div (base + materials): no source states the count of ${labels.join(", ")}, so no EV is computed and it is not ranked`;
  return { ...report, status: "unknown-cost", evDiv: 0, marginPct: 0, returnFlagged: false, nearMiss: null, error };
}

export function repriceReport(report: RecipeMarginReport, lines: MaterialReportLine[]): RecipeMarginReport {
  const { base, result, hitRate } = report;
  if (report.status !== "ok" || !base || !result) return report;
  const materialsDiv = lines.reduce((sum, l) => sum + (l.totalDiv ?? 0), 0);
  const today = { ...report, materials: lines, materialsDiv };
  const unpriced = lines.filter((l) => l.totalDiv == null).map((l) => l.label);
  if (unpriced.length > 0) {
    const error = `no price today for: ${unpriced.join(", ")}`;
    return { ...today, status: "missing-materials", evDiv: 0, marginPct: 0, returnFlagged: false, nearMiss: null, error };
  }
  if (uncounted(lines).length > 0) return withoutMargin(today, uncounted(lines));
  // a report written before near-misses existed has none to redo
  const nearMiss = report.nearMiss && result.band ? computeNearMiss(base.priceDiv, result.band, materialsDiv, hitRate, { base, result }) : null;
  return { ...today, ...computeMargin(base.priceDiv, result.priceDiv, materialsDiv, hitRate), nearMiss };
}
