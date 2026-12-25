import { z } from "zod/v3";
import { budgetFromNetWorth } from "../core/opportunities/budget";

/**
 * The player's craft budget: a number in Divine or Chaos kept in the browser, shared by the recipe
 * list and "My item, what now?". Until one is typed it defaults to the same share of net worth the
 * Opportunities board spends from. Pure and client-safe.
 */

export const CRAFT_BUDGET_KEY = "craft-budget";
export const BUDGET_UNITS = ["div", "chaos"] as const;
export type BudgetUnit = (typeof BUDGET_UNITS)[number];

export const storedBudgetSchema = z.object({
  unit: z.enum(BUDGET_UNITS),
  /** Absent: never set (the net-worth default applies). null: cleared, meaning no budget. */
  amount: z.number().finite().nonnegative().nullable().optional(),
  onlyAffordable: z.boolean().optional(),
});
export type StoredBudget = z.infer<typeof storedBudgetSchema>;

export interface ResolvedBudget {
  unit: BudgetUnit;
  /** In `unit`, for the input; null = empty. */
  amount: number | null;
  /** What costs are compared with; null = no budget. */
  budgetDiv: number | null;
  source: "manual" | "net-worth" | "none";
  /** The unit is Chaos and there is no live Chaos rate to convert with. */
  rateMissing: boolean;
  /** Share of net worth the default takes, in percent. */
  sharePct: number;
}

const usableRate = (chaosPerDivine: number | null): chaosPerDivine is number => chaosPerDivine != null && chaosPerDivine > 0;

export function toDiv(amount: number, unit: BudgetUnit, chaosPerDivine: number | null): number | null {
  if (unit === "div") return amount;
  return usableRate(chaosPerDivine) ? amount / chaosPerDivine : null;
}

export function fromDiv(div: number, unit: BudgetUnit, chaosPerDivine: number | null): number | null {
  if (unit === "div") return div;
  return usableRate(chaosPerDivine) ? div * chaosPerDivine : null;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function resolveBudget(stored: StoredBudget, netWorthDiv: number | null, chaosPerDivine: number | null): ResolvedBudget {
  const { unit } = stored;
  const fallback = budgetFromNetWorth(netWorthDiv == null ? null : { netWorthDiv, at: "" });
  const rateMissing = unit === "chaos" && !usableRate(chaosPerDivine);
  const base = { unit, rateMissing, sharePct: fallback.sharePct };
  if (stored.amount === null) return { ...base, amount: null, budgetDiv: null, source: "none" };
  if (stored.amount !== undefined) {
    return { ...base, amount: stored.amount, budgetDiv: toDiv(stored.amount, unit, chaosPerDivine), source: "manual" };
  }
  if (fallback.capDiv == null) return { ...base, amount: null, budgetDiv: null, source: "none" };
  const shown = fromDiv(fallback.capDiv, unit, chaosPerDivine);
  return { ...base, amount: shown == null ? null : round2(shown), budgetDiv: fallback.capDiv, source: "net-worth" };
}

/** "3 div more" / "40 chaos more" style amount, in the unit the player budgets in. */
export function needAmount(needDiv: number, unit: BudgetUnit, chaosPerDivine: number | null): string {
  const inChaos = unit === "chaos" && usableRate(chaosPerDivine);
  const value = inChaos ? needDiv * chaosPerDivine : needDiv;
  // rounded up: a shortfall must never read smaller than it is
  const places = value >= 10 ? 1 : value >= 1 ? 10 : 100;
  return `${(Math.ceil(value * places - 1e-6) / places).toLocaleString("en")} ${inChaos ? "chaos" : "div"}`;
}
