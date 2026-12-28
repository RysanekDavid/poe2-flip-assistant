"use client";

import type { BudgetFit, KnownCost } from "../../../core/craftCostTier";
import { needAmount } from "../../../lib/craftBudget";
import { priceLabel } from "../craftView";
import type { CraftBudget } from "./useCraftBudget";

type BudgetUnits = Pick<CraftBudget, "unit" | "chaosPerDivine">;

export function costLabel(cost: Pick<KnownCost, "knownDiv" | "complete">, div: number | null, ex: number | null): string {
  if (cost.knownDiv == null || div == null) return "not priced";
  return `${cost.complete ? "" : "at least "}${priceLabel(div, ex)}`;
}

/** Why a sum is only a lower bound, or nothing when it is whole. */
export const missingText = (cost: Pick<KnownCost, "missing" | "uncounted">): string =>
  [
    ...(cost.missing.length > 0 ? [`no price for ${cost.missing.join(", ")}`] : []),
    ...(cost.uncounted.length > 0 ? [`nobody states how many it takes: ${cost.uncounted.join(", ")}`] : []),
  ].join("; ");

/** Whether it fits the budget: "needs X more" above it, "fits" inside it when asked to say so. */
export function FitTag({ fit, budget, showFits = false }: { fit: BudgetFit; budget: BudgetUnits; showFits?: boolean }) {
  switch (fit.kind) {
    case "no-budget":
      return null;
    case "fits":
      return showFits ? <span className="text-xs text-neutral-300">fits budget</span> : null;
    case "unknown":
      return showFits ? (
        <span className="cursor-help text-xs text-neutral-400" title="something has no price or no known count, so whether it fits your budget is unknown">
          price incomplete
        </span>
      ) : null;
    case "over":
      return (
        <span className="rounded border border-neutral-500 px-1.5 text-xs text-neutral-100">
          needs {fit.atLeast ? "at least " : ""}
          {needAmount(fit.needDiv, budget.unit, budget.chaosPerDivine)} more
        </span>
      );
  }
}
