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
  // a report written before near-misses existed has none to redo
  const nearMiss = report.nearMiss && result.band ? computeNearMiss(base.priceDiv, result.band, materialsDiv, hitRate, { base, result }) : null;
  return { ...today, ...computeMargin(base.priceDiv, result.priceDiv, materialsDiv, hitRate), nearMiss };
}
