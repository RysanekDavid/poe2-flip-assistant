/**
 * "I have 80 chaos, what should I craft?" (pure). Plain EV per attempt answers a different
 * question: a recipe with the best EV and a 5% hit rate most likely just burns a small budget. So
 * the budget view leads with the chance of at least one hit and only then ranks by profit.
 */

export const MONEY_UNITS = ["div", "chaos", "ex"] as const;
export type MoneyUnit = (typeof MONEY_UNITS)[number];

/** An amount in the currency the player typed, so a moving rate never rewrites what they entered. */
export interface Money {
  amount: number;
  unit: MoneyUnit;
}

export interface MoneyRates {
  exaltPerDivine: number | null;
  chaosPerDivine: number | null;
}

/** Div value of `money`, or null while there is no rate for its currency. */
export function moneyToDiv(money: Money, rates: MoneyRates): number | null {
  if (money.unit === "div") return money.amount;
  const perDiv = money.unit === "chaos" ? rates.chaosPerDivine : rates.exaltPerDivine;
  return perDiv != null && perDiv > 0 ? money.amount / perDiv : null;
}

/** One attempt in Div: what it costs and what a hit sells for. */
export interface TryQuote {
  baseDiv: number;
  materialsDiv: number; // expected quantities: 0.35 of an orb counts as 0.35
  entryDiv: number; // what the first attempt needs in hand: the same bill in whole orbs
  hitRate: number; // 0..1
  saleDiv: number;
  basesListed: number | null; // bases on sale at the last scan; null = unknown (the player typed the price)
}

export const costOf = (q: Pick<TryQuote, "baseDiv" | "materialsDiv">): number => q.baseDiv + q.materialsDiv;
/** The first attempt never needs less than an average one costs. */
const firstOf = (q: TryQuote): number => Math.max(q.entryDiv, costOf(q));
export const evOf = (q: TryQuote): number => q.hitRate * q.saleDiv - costOf(q);

export interface BudgetOutcome {
  attempts: number; // whole attempts the budget pays for, at most one per base known to be on sale
  limit: "budget" | "listed" | "unknown-supply"; // what stops them: money, the listed bases, or not knowing how many there are
  chance: number; // of at least one hit within them
  expectedDiv: number; // average profit when you stop at the first hit
  worstDiv: number; // average spend when every attempt misses (materials are expected quantities)
}

/** Under this chance of any hit, a pick is listed as risky instead of recommended. */
export const LIKELY_CHANCE = 0.5;

// 400 / 0.4 can land a hair under a whole number; an exactly affordable attempt must count.
const ROUNDING = 1e-9;

/**
 * What a budget buys. Profit assumes you stop at the first hit: pricing every affordable attempt as
 * its own sale would let a 1-exalt base win with hundreds of sales the market could never absorb.
 * Null when not even one attempt is affordable.
 */
export function budgetOutcome(q: TryQuote, budgetDiv: number): BudgetOutcome | null {
  const cost = costOf(q);
  if (!(cost > 0) || !(q.hitRate > 0) || q.hitRate > 1) throw new Error(`budgetOutcome: cost ${cost} / hit rate ${q.hitRate} out of range`);
  // the first attempt is bought in whole orbs, the leftovers make the next ones cost the average
  const affordable = 1 + Math.floor((budgetDiv - firstOf(q)) / cost + ROUNDING);
  if (affordable < 1) return null;
  // hundreds of tries on ten listed bases would turn a long shot into a "sure" pick
  // a typed price vouches for the one base the player saw, not for a supply
  const supply = Math.max(1, q.basesListed ?? 1);
  const attempts = Math.min(affordable, supply);
  const chance = 1 - (1 - q.hitRate) ** attempts;
  const spent = (chance / q.hitRate) * cost; // expected attempts until the first hit, capped by the budget
  return {
    attempts,
    limit: attempts === affordable ? "budget" : q.basesListed == null ? "unknown-supply" : "listed",
    chance,
    expectedDiv: chance * q.saleDiv - spent,
    worstDiv: attempts * cost,
  };
}

export interface BudgetInput {
  key: string;
  quote: TryQuote | null; // null = something has no price
  trusted: boolean; // the prices behind the quote pass the ranking gate
}

export interface BudgetPick<T> {
  row: T;
  quote: TryQuote;
  outcome: BudgetOutcome;
}

/** Every recipe lands in exactly one list, so the view can account for the ones it does not offer. */
export interface BudgetRanking<T> {
  likely: BudgetPick<T>[];
  risky: BudgetPick<T>[];
  overBudget: Array<{ row: T; costDiv: number }>; // profitable, but one attempt costs more; cheapest first
  losing: T[];
  untrusted: T[];
  unpriced: T[];
}

export function rankByBudget<T extends BudgetInput>(rows: readonly T[], budgetDiv: number): BudgetRanking<T> {
  const out: BudgetRanking<T> = { likely: [], risky: [], overBudget: [], losing: [], untrusted: [], unpriced: [] };
  for (const row of rows) {
    const { quote } = row;
    if (!quote) out.unpriced.push(row);
    else if (evOf(quote) <= 0) out.losing.push(row);
    else if (!row.trusted) out.untrusted.push(row);
    else {
      const outcome = budgetOutcome(quote, budgetDiv);
      if (!outcome) out.overBudget.push({ row, costDiv: firstOf(quote) });
      else (outcome.chance >= LIKELY_CHANCE ? out.likely : out.risky).push({ row, quote, outcome });
    }
  }
  const byKey = (a: T, b: T): number => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  const byProfit = (a: BudgetPick<T>, b: BudgetPick<T>): number => b.outcome.expectedDiv - a.outcome.expectedDiv || byKey(a.row, b.row);
  out.likely.sort(byProfit);
  out.risky.sort(byProfit);
  out.overBudget.sort((a, b) => a.costDiv - b.costDiv || byKey(a.row, b.row));
  return out;
}
