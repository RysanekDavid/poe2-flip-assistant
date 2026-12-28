"use client";

import {
  budgetStorageKey,
  resolveBudget,
  storedBudgetSchema,
  switchUnit,
  type BudgetUnit,
  type ResolvedBudget,
  type StoredBudget,
} from "../../../lib/craftBudget";
import { useNavMode } from "../../shell/NavModeProvider";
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
  const userId = useNavMode().me.id;
  const [stored, setStored] = usePersistedChoice<StoredBudget>(budgetStorageKey(userId), storedBudgetSchema, UNSET);
  const netWorthDiv = useNetWorthSummary().data?.netWorthDiv ?? null;
  const resolved = resolveBudget(stored, netWorthDiv, chaosPerDivine);
  const canReset = stored.amount !== undefined && netWorthDiv != null && netWorthDiv > 0;
  return {
    ...resolved,
    chaosPerDivine,
    onlyAffordable: stored.onlyAffordable ?? false,
    setAmount: (amount) => setStored({ ...stored, amount, unconverted: false }),
    setUnit: (unit) => setStored(switchUnit(stored, unit, chaosPerDivine)),
    setOnlyAffordable: (onlyAffordable) => setStored({ ...stored, onlyAffordable }),
    resetToNetWorth: canReset ? () => setStored({ unit: stored.unit, onlyAffordable: stored.onlyAffordable }) : null,
  };
}
