"use client";

import {
  CRAFT_BUDGET_KEY,
  resolveBudget,
  storedBudgetSchema,
  type BudgetUnit,
  type ResolvedBudget,
  type StoredBudget,
} from "../../../lib/craftBudget";
import { usePersistedChoice } from "../../ui/usePersistedChoice";
import { useNetWorthSummary } from "../../wealth/useNetWorthSummary";

const UNSET: StoredBudget = { unit: "div" };

export interface CraftBudget extends ResolvedBudget {
  chaosPerDivine: number | null;
  onlyAffordable: boolean;
  /** null clears the budget; it does not come back to the net-worth default on its own. */
  setAmount: (amount: number | null) => void;
  setUnit: (unit: BudgetUnit) => void;
  setOnlyAffordable: (on: boolean) => void;
  /** Offered only when a net worth is on record and the player typed something else. */
  resetToNetWorth: (() => void) | null;
}

export function useCraftBudget(chaosPerDivine: number | null): CraftBudget {
  const [stored, setStored] = usePersistedChoice<StoredBudget>(CRAFT_BUDGET_KEY, storedBudgetSchema, UNSET);
  const netWorthDiv = useNetWorthSummary().data?.netWorthDiv ?? null;
  const resolved = resolveBudget(stored, netWorthDiv, chaosPerDivine);
  const canReset = stored.amount !== undefined && netWorthDiv != null && netWorthDiv > 0;
  return {
    ...resolved,
    chaosPerDivine,
    onlyAffordable: stored.onlyAffordable ?? false,
    setAmount: (amount) => setStored({ ...stored, amount }),
    setUnit: (unit) => setStored({ ...stored, unit }),
    setOnlyAffordable: (onlyAffordable) => setStored({ ...stored, onlyAffordable }),
    resetToNetWorth: canReset ? () => setStored({ unit: stored.unit, onlyAffordable: stored.onlyAffordable }) : null,
  };
}
