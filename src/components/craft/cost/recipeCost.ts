import { entryCost, type EntryCost } from "../../../core/craftCostTier";
import type { RecipeView } from "../craftView";
import { recipeHitRate } from "../ProvenanceChips";

/**
 * One try of a recipe at current prices: the base of the latest scan (the only base price there is)
 * plus every material at today's exchange price and its expected quantity, over the same hit rate
 * the EV uses. A craft-to-use recipe is never scanned, so its base is always a missing part.
 */
export function recipeCost(r: Pick<RecipeView, "report" | "provenance" | "liveMaterials">): EntryCost {
  const parts = [
    { label: "the base", div: r.report?.base?.priceDiv ?? null },
    ...r.liveMaterials.map((line) => ({ label: line.label, div: line.totalDiv })),
  ];
  return entryCost(parts, recipeHitRate(r).effective);
}
