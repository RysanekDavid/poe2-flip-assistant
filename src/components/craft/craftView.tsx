"use client";

// Type-only imports are erased at build → safe to pull the canonical report shapes into client
// components instead of hand-duplicating them (which drifts from the engine).
import type { CraftDomain, CraftGuide, CraftPurpose, MaterialReportLine, RecipeMarginReport } from "../../core/craftRecipes";
import type { RankGate } from "../../core/craftValuation";
import type { ResolvedPreview } from "../../core/itemView";
import type { ProvenanceView } from "../../core/craftProvenance/schema";

/** The margins-route response row: static recipe meta + the latest live report + EV history. */
export interface RecipeView {
  key: string;
  label: string;
  domain: CraftDomain;
  purpose: CraftPurpose; // "use" = craft-to-use: never scanned, no margin
  hotFor: string[]; // classes this item is hot for, hottest first (craftDemand)
  heroIcon: string | null;
  guide: CraftGuide;
  // the item through the craft, from /api/craft/previews; null until it arrives (or if it failed)
  preview: ResolvedPreview | null;
  // sources, verified patch, staleness, step legality and the hit rate the EV uses (calibrated)
  provenance: ProvenanceView;
  baseSpec: { label: string; note: string };
  resultSpec: { label: string; note: string };
  materialSpecs: Array<{ id: string; label: string; group: string; qty: number; note: string | null }>;
  report: RecipeMarginReport | null;
  gate: RankGate; // may this report drive a top pick / alert (server-computed)
  scannedAt: string | null;
  scanStale: boolean; // the stored scan is too old to rank
  lastError: string | null; // transient failure of a newer scan; the report is the last good one
  lastErrorAt: string | null;
  evHistory: number[];
  liveMaterials: MaterialReportLine[]; // today's exchange prices; needs no scan
}

/**
 * Materials total in Div at today's exchange prices; null while a line has no price or no known count. The Craft tab
 * never shows the scan's own material prices: they can be hours older than the ones beside them.
 */
export function materialsTotal(r: Pick<RecipeView, "liveMaterials">): number | null {
  const lines = r.liveMaterials;
  if (lines.some((l) => l.totalDiv == null || l.countUnknown)) return null;
  return lines.reduce((s, l) => s + (l.totalDiv ?? 0), 0);
}

/** The total as text: "at least X" when a count is unknown, "—" while something has no price. */
export function materialsTotalLabel(r: Pick<RecipeView, "liveMaterials">, exPerDiv: number | null): string {
  const lines = r.liveMaterials;
  if (lines.some((l) => l.totalDiv == null)) return "—";
  const floor = priceLabel(lines.reduce((s, l) => s + (l.totalDiv ?? 0), 0), exPerDiv);
  return lines.some((l) => l.countUnknown) ? `at least ${floor}` : floor;
}

/** Per-material display info (live price label + item art) resolved by the parent panel. */
export interface MatDisplay {
  price: string | null;
  icon: string | null;
}
export type MatInfoFn = (id: string) => MatDisplay;

// Static class map — Tailwind's JIT can't see dynamically-built class names.
const ICON_SIZE = { 4: "h-4 w-4", 5: "h-5 w-5", 6: "h-6 w-6" } as const;

/** Small item-art icon; renders nothing when the art isn't known yet. */
export function MatIcon({ icon, size = 5 }: { icon: string | null; size?: keyof typeof ICON_SIZE }) {
  if (!icon) return null;
  // eslint-disable-next-line @next/next/no-img-element -- poecdn art, fixed tiny size, no optimization needed
  return <img src={icon} alt="" className={`inline-block ${ICON_SIZE[size]} shrink-0 object-contain`} />;
}

/** "12.3 div" primary, exalt fallback under 1 Div, "—" when absent. */
export function priceLabel(div: number | null | undefined, exPerDiv: number | null): string {
  if (div == null || div <= 0) return "—";
  if (div >= 1) return `${div.toLocaleString("en", { maximumFractionDigits: 2 })} div`;
  if (exPerDiv && exPerDiv > 0) {
    const e = div * exPerDiv;
    return `${e.toLocaleString("en", { maximumFractionDigits: e >= 10 ? 0 : 1 })} ex`;
  }
  return `${div.toPrecision(2)} div`;
}

/** Signed variant for EV — negative EV is a real number the user must see, not missing data. */
export function evLabel(div: number | null | undefined, exPerDiv: number | null): string {
  if (div == null || !Number.isFinite(div)) return "—";
  if (div === 0) return "0 div";
  const sign = div < 0 ? "−" : "+";
  return `${sign}${priceLabel(Math.abs(div), exPerDiv)}`;
}
