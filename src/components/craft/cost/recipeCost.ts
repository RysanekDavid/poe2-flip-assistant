import { entryCost, type EntryCost } from "../../../core/craftCostTier";
import type { RecipeView } from "../craftView";
import { recipeHitRate } from "../ProvenanceChips";

/* 0.35 of an orb means "on about one try in three": you still need a whole one in hand. */
const wholeOrbs = (qty: number): number => Math.ceil(qty - 1e-9);

/**
 * One try of a recipe at current prices: the base of the latest scan, or the price the player typed
 * where the scan has none (`ownBaseDiv`), plus every material at today's exchange price, in whole orbs. The average per success keeps the
 * expected quantities and the hit rate the EV uses. A craft-to-use recipe is never scanned, so its
 * base is always a missing part.
 */
export function recipeCost(r: Pick<RecipeView, "report" | "provenance" | "liveMaterials">, ownBaseDiv: number | null = null): EntryCost {
  const parts = [
    { label: "the base", div: r.report?.base?.priceDiv ?? ownBaseDiv },
    ...r.liveMaterials.map((line) => ({
      label: line.label,
      div: line.unitDiv == null ? null : line.unitDiv * wholeOrbs(line.qty),
      averageDiv: line.totalDiv,
      countUnknown: line.countUnknown,
    })),
  ];
  return entryCost(parts, recipeHitRate(r).effective);
}
