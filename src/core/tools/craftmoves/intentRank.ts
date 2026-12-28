import { budgetFit, sumCost, type BudgetFit, type KnownCost } from "../../../core/craftCostTier";
import type { PricedMoveView } from "../../../lib/tools/craftMovesContract";
import { GROUP_ORDER, type IntentOption } from "./intent";

/** The order a player reads the answers in, once prices and a budget are known. Pure. */

/** Rows shown per group before "show N more". */
export const TOP_PER_GROUP = 3;

export interface RankedOption extends IntentOption {
  cost: KnownCost;
  fit: BudgetFit;
}

export const moveCost = (move: PricedMoveView): KnownCost =>
  sumCost(move.materials.map((m) => ({ label: m.label, div: m.unitDiv == null ? null : m.unitDiv * m.qty })));

/** Fits the budget, then fully priced, then partly priced ("at least X"), then unpriced. */
function priceRank({ cost, fit }: RankedOption): number {
  if (fit.kind === "fits") return 0;
  if (cost.complete) return 1;
  return cost.knownDiv == null ? 3 : 2;
}

/**
 * Within each group: moves that leave every "keep" mod alone first, then by price standing. The sort
 * is stable, so the intent filter's own order (sure side, verified, cheapest) settles the ties.
 */
export function rankOptions(options: readonly IntentOption[], budgetDiv: number | null): RankedOption[] {
  return options
    .map((option) => {
      const cost = moveCost(option.move);
      return { ...option, cost, fit: budgetFit(cost, budgetDiv) };
    })
    .sort((a, b) => GROUP_ORDER[a.group] - GROUP_ORDER[b.group] || Number(a.keptAtRisk > 0) - Number(b.keptAtRisk > 0) || priceRank(a) - priceRank(b));
}
