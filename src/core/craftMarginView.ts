import { getCraftMargins, getMarginHistory, getMaterialPrices, type MaterialPrice } from "../db/craftQueries";
import { ALL_MATERIALS } from "./craftMaterials";
import { priceMaterials } from "./craftLegPricing";
import { RECIPES, recipePurpose, type CraftRecipe, type MaterialReportLine, type RecipeMarginReport } from "./craftRecipes";
import { parseStoredReport, rowFreshness } from "./craftReports";
import { materialsHeld, repriceReport } from "./craftReprice";
import { rankGate, type RankGate, type ReportFreshness } from "./craftValuation";
import { provenanceViews } from "./craftProvenance/view";
import { hotClasses, hotInfo } from "./craftDemand/hot";
import { demandFor, loadCraftDemand } from "./craftDemand/load";
import { calibrationStats } from "./craftProvenance/samples";
import type { ProvenanceView } from "./craftProvenance/schema";

/**
 * The read side of the craft margins: each recipe's static metadata, its stored scan (if any)
 * redone with today's exchange prices for its materials, which need no scan and no POESESSID.
 */

/** Static (non-priced) recipe metadata the breakdown UI needs alongside the live report. */
function recipeMeta(r: CraftRecipe) {
  return {
    key: r.key,
    label: r.label,
    domain: r.domain,
    purpose: recipePurpose(r),
    hotFor: hotClasses(demandFor(r)),
    heroIcon: r.heroIcon ?? null,
    guide: r.guide,
    baseSpec: { label: r.base.label, note: r.base.note },
    resultSpec: { label: r.result.label, note: r.result.note },
    materialSpecs: r.materials.map((m) => ({
      id: m.material.id,
      label: m.material.label,
      group: m.material.group,
      qty: m.qtyPerAttempt,
      note: m.note ?? null,
    })),
  };
}

function viewOf(views: ReadonlyMap<string, ProvenanceView>, key: string): ProvenanceView {
  const view = views.get(key);
  if (!view) throw new Error(`no provenance view for recipe ${key}`);
  return view;
}

/** Item art for every registered material — chips/checklists render the actual item icons. */
function materialIcons(prices: ReadonlyMap<string, MaterialPrice>): Record<string, string> {
  const icons: Record<string, string> = {};
  for (const [id, p] of prices) {
    if (p.icon) icons[id] = p.icon;
  }
  return icons;
}

/** The ranking gate on a repriced report, plus the age of the prices it was redone with. */
function gateToday(report: RecipeMarginReport, freshness: ReportFreshness, lines: readonly MaterialReportLine[]): RankGate {
  const reasons = [...rankGate(report, freshness).reasons, ...materialsHeld(lines)];
  return { ok: reasons.length === 0, reasons };
}

export function craftMarginRows(league: string) {
  const stored = new Map(getCraftMargins(league).map((r) => [r.recipe_key, r]));
  const { views, audit } = provenanceViews(RECIPES, calibrationStats(RECIPES));
  const matPrices = getMaterialPrices(league, ALL_MATERIALS.map((m) => m.id));
  const recipes = RECIPES.map((r) => {
    const row = stored.get(r.key);
    // priced here for every recipe: the shopping list must not wait for a trade2 scan
    const { lines } = priceMaterials(r, matPrices);
    const scan = row ? parseStoredReport(r.key, row.report_json) : null;
    const report = scan && repriceReport(scan, lines);
    const freshness = row ? rowFreshness(row) : null;
    return {
      ...recipeMeta(r),
      provenance: viewOf(views, r.key),
      report,
      gate: report && freshness ? gateToday(report, freshness, lines) : { ok: false, reasons: ["not scanned yet"] },
      scannedAt: row?.scanned_at ?? null,
      // on its own because the gate stops at "leg-failed" and never reaches the age of the other leg
      scanStale: freshness != null && freshness.ageMs > freshness.maxAgeMs,
      // a transient trade2 failure since that scan — the report above is the last GOOD one
      lastError: row?.last_error ?? null,
      lastErrorAt: row?.last_error_at ?? null,
      // EVs stored before the recipe was marked were computed against a floor: no trend either
      evHistory: r.materials.some((m) => m.countUnknown) ? [] : getMarginHistory(league, r.key).map((h) => h.ev_div),
      liveMaterials: lines,
    };
  });
  return { recipes, audit, icons: materialIcons(matPrices), hot: hotInfo(loadCraftDemand()) };
}
