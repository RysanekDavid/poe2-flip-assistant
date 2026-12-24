import { getCraftMargins, getMarginHistory, getMaterialPrices, type MaterialPrice } from "../db/craftQueries";
import { ALL_MATERIALS } from "./craftMaterials";
import { loadPreviewData } from "./craftPreview/previewData";
import { resolvePreview } from "./craftPreview/resolve";
import { loadCraftCatalog } from "./tools/craftmoves/catalog";
import type { ResolvedPreview } from "./itemView";
import { priceMaterials } from "./craftLegPricing";
import { RECIPES, recipePurpose, type CraftRecipe } from "./craftRecipes";
import { parseStoredReport, rowFreshness } from "./craftReports";
import { rankGate } from "./craftValuation";
import { provenanceViews } from "./craftProvenance/view";
import { calibrationStats } from "./craftProvenance/samples";
import type { ProvenanceView } from "./craftProvenance/schema";

/**
 * The read side of the craft margins: each recipe's static metadata, its stored scan (if any) and
 * today's exchange prices for its materials, which need no scan and no POESESSID.
 */

const previews = new Map<string, ResolvedPreview>();

/** Resolved once per process: it only reads committed game data, and the route is polled. */
function previewOf(r: CraftRecipe): ResolvedPreview {
  let view = previews.get(r.key);
  if (!view) {
    view = resolvePreview(loadCraftCatalog(), loadPreviewData(), r.preview, r.key, !r.base.type);
    previews.set(r.key, view);
  }
  return view;
}

/** Static (non-priced) recipe metadata the breakdown UI needs alongside the live report. */
function recipeMeta(r: CraftRecipe) {
  return {
    key: r.key,
    label: r.label,
    domain: r.domain,
    purpose: recipePurpose(r),
    heroIcon: r.heroIcon ?? null,
    guide: r.guide,
    preview: previewOf(r),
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

export function craftMarginRows(league: string) {
  const stored = new Map(getCraftMargins(league).map((r) => [r.recipe_key, r]));
  const { views, audit } = provenanceViews(RECIPES, calibrationStats(RECIPES));
  const matPrices = getMaterialPrices(league, ALL_MATERIALS.map((m) => m.id));
  const recipes = RECIPES.map((r) => {
    const row = stored.get(r.key);
    const report = row ? parseStoredReport(r.key, row.report_json) : null;
    return {
      ...recipeMeta(r),
      provenance: viewOf(views, r.key),
      report,
      gate: report && row ? rankGate(report, rowFreshness(row)) : { ok: false, reasons: ["not scanned yet"] },
      scannedAt: row?.scanned_at ?? null,
      // a transient trade2 failure since that scan — the report above is the last GOOD one
      lastError: row?.last_error ?? null,
      lastErrorAt: row?.last_error_at ?? null,
      evHistory: getMarginHistory(league, r.key).map((h) => h.ev_div),
      // priced here for every recipe: the shopping list must not wait for a trade2 scan
      liveMaterials: priceMaterials(r, matPrices).lines,
    };
  });
  return { recipes, audit, icons: materialIcons(matPrices) };
}
