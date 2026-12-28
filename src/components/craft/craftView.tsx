"use client";

// Type-only imports are erased at build → safe to pull the server's shapes into client components
// instead of hand-duplicating them (which drifts).
import type { RecipeGuide } from "../../core/craftGuides";
import type { ResolvedPreview } from "../../core/itemView";

/** One recipe as the guides route sends it, plus its item preview. */
export interface RecipeView extends RecipeGuide {
  // the item through the craft, from /api/craft/previews; null until it arrives (or if it failed)
  preview: ResolvedPreview | null;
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

/** Signed variant — a negative net is a real number the user must see, not missing data. */
export function signedLabel(div: number | null | undefined, exPerDiv: number | null): string {
  if (div == null || !Number.isFinite(div)) return "—";
  if (div === 0) return "0 div";
  const sign = div < 0 ? "−" : "+";
  return `${sign}${priceLabel(Math.abs(div), exPerDiv)}`;
}
