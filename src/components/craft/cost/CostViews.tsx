"use client";

import type { BudgetFit, EntryCost, KnownCost } from "../../../core/craftCostTier";
import { needAmount } from "../../../lib/craftBudget";
import { priceLabel } from "../craftView";
import { pct } from "../ProvenanceChips";
import { TierChip } from "./TierMarks";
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

const ONE_TRY = "what you need in hand for one try: base (latest scan, or your own price) + materials (today's exchange), in whole orbs";
const perSuccessTip = (hitRate: number): string => `an average over many tries: expected quantities ÷ ${pct(hitRate)} hit rate — a real run can cost far more`;

/** The row's one cost figure; the average per success rides in the tooltip. */
export function RowCost({ cost, ex }: { cost: EntryCost; ex: number | null }) {
  if (cost.knownDiv == null) return null;
  const tip = [
    ONE_TRY,
    `average per success: ${costLabel(cost, cost.perSuccessDiv, ex)} (${perSuccessTip(cost.hitRate)})`,
    missingText(cost),
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <span className="cursor-help tabular-nums text-neutral-300" title={tip}>
      1 try {costLabel(cost, cost.knownDiv, ex)}
    </span>
  );
}

/** The expanded recipe's cost line: tier chip, one try, average per success. */
export function CostSummary({ cost, fit, budget, ex }: { cost: EntryCost; fit: BudgetFit; budget: BudgetUnits; ex: number | null }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-300">
      <TierChip tier={cost.tier} />
      <span title={missingText(cost) || ONE_TRY}>
        one try <span className="tabular-nums text-neutral-100">{costLabel(cost, cost.knownDiv, ex)}</span>
      </span>
      <span title={perSuccessTip(cost.hitRate)}>
        average per success <span className="tabular-nums text-neutral-100">{costLabel(cost, cost.perSuccessDiv, ex)}</span>
      </span>
      <FitTag fit={fit} budget={budget} showFits={cost.knownDiv != null} />
    </p>
  );
}
