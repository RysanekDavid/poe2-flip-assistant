/**
 * What one try of a craft costs, and which cost level that puts it in. Pure and client-safe.
 * Nothing here is guessed: a part with no price is named in `missing` and the sum becomes a lower
 * bound ("at least X"). A lower bound never places a craft in a cheaper level or inside a budget.
 */

export const COST_TIERS = ["starter", "budget", "investment", "endgame"] as const;
export type CostTier = (typeof COST_TIERS)[number];
/** "incomplete": a part has no price, so how much one try costs is not known. */
export type TierKey = CostTier | "incomplete";

/**
 * Lowest cost of one try, in Divine, for each tier above Starter. Our judgement, not a game fact:
 * under 1 Div is pocket change, 10 Div is where one failed try hurts, 40 Div is a saved-up craft.
 */
export const TIER_FLOOR_DIV = { budget: 1, investment: 10, endgame: 40 } as const;

/** Summed conversions drift in the last bits; a cost equal to the budget must still fit it. */
const EPSILON_DIV = 1e-9;

export interface CostPart {
  label: string;
  /** Divine you must hold for one try (quantities in whole orbs); null = no price. */
  div: number | null;
  /** Expected spend over many tries, when it differs (an orb used on only some of them). */
  averageDiv?: number | null;
  /** Priced, but nobody states how many it takes: the price counts as a floor only. */
  countUnknown?: boolean;
}

export interface KnownCost {
  /** Sum of the priced parts; null when nothing at all is priced. */
  knownDiv: number | null;
  /** False when a part has no price or no known count, so `knownDiv` is only "at least". */
  complete: boolean;
  missing: string[];
  /** Priced parts of unknown count. */
  uncounted: string[];
}

export function sumCost(parts: readonly CostPart[]): KnownCost {
  let sum = 0;
  let priced = 0;
  const missing: string[] = [];
  const uncounted: string[] = [];
  for (const part of parts) {
    // a zero or negative price means the source did not price it, never "free"
    if (part.div == null || !Number.isFinite(part.div) || part.div <= 0) missing.push(part.label);
    else {
      sum += part.div;
      priced += 1;
      if (part.countUnknown) uncounted.push(part.label);
    }
  }
  return { knownDiv: priced > 0 ? sum : null, complete: missing.length === 0 && uncounted.length === 0 && priced > 0, missing, uncounted };
}

export function tierOfCost({ knownDiv, complete }: Pick<KnownCost, "knownDiv" | "complete">): TierKey {
  if (knownDiv == null) return "incomplete";
  // the known part alone reaching the top level proves it; below that, a lower bound proves nothing
  if (knownDiv + EPSILON_DIV >= TIER_FLOOR_DIV.endgame) return "endgame";
  if (!complete) return "incomplete";
  if (knownDiv + EPSILON_DIV >= TIER_FLOOR_DIV.investment) return "investment";
  if (knownDiv + EPSILON_DIV >= TIER_FLOOR_DIV.budget) return "budget";
  return "starter";
}

export interface EntryCost extends KnownCost {
  tier: TierKey;
  /** Average spend per success: expected spend of a try ÷ hit rate. A lower bound too when the entry cost is. */
  perSuccessDiv: number | null;
  hitRate: number;
}

export function entryCost(parts: readonly CostPart[], hitRate: number): EntryCost {
  if (!(hitRate >= 0 && hitRate <= 1)) throw new Error(`craft cost: hit rate must be in [0, 1], got ${hitRate}`);
  const cost = sumCost(parts);
  const average = sumCost(parts.map((p) => ({ label: p.label, div: p.averageDiv === undefined ? p.div : p.averageDiv }))).knownDiv;
  const perSuccessDiv = average != null && hitRate > 0 ? average / hitRate : null;
  return { ...cost, tier: tierOfCost(cost), perSuccessDiv, hitRate };
}

export type BudgetFit =
  | { kind: "no-budget" }
  | { kind: "fits" }
  /** `atLeast`: parts are unpriced, so the shortfall is only the known one. */
  | { kind: "over"; needDiv: number; atLeast: boolean }
  /** The known part fits but something is unpriced: it may or may not be affordable. */
  | { kind: "unknown" };

export function budgetFit(cost: KnownCost, budgetDiv: number | null): BudgetFit {
  if (budgetDiv == null) return { kind: "no-budget" };
  if (cost.knownDiv != null && cost.knownDiv > budgetDiv + EPSILON_DIV) {
    return { kind: "over", needDiv: cost.knownDiv - budgetDiv, atLeast: !cost.complete };
  }
  return cost.complete ? { kind: "fits" } : { kind: "unknown" };
}

/** Within budget first, then "can't tell", then above it. */
const FIT_ORDER: Readonly<Record<BudgetFit["kind"], number>> = { "no-budget": 0, fits: 0, unknown: 1, over: 2 };

export interface TierRow<T> {
  item: T;
  cost: EntryCost;
  fit: BudgetFit;
}

export interface TierGroup<T> {
  tier: TierKey;
  rows: TierRow<T>[];
}

export interface TierListing<T> {
  /** Cheapest tier first, "incomplete" last; empty tiers are left out. */
  groups: TierGroup<T>[];
  /** What "only what I can afford" took out. */
  hidden: { over: number; unknown: number };
}

export interface GroupOptions<T> {
  budgetDiv: number | null;
  onlyAffordable: boolean;
  /** Rows that must stay whatever the budget says (an open card holds the player's session). */
  keep: (item: T) => boolean;
}

/** Sections a list by cost tier. Inside a tier the caller's order survives within each budget group. */
export function groupByTier<T>(items: readonly T[], costOf: (item: T) => EntryCost, opts: GroupOptions<T>): TierListing<T> {
  const hidden = { over: 0, unknown: 0 };
  const shown: TierRow<T>[] = [];
  for (const item of items) {
    const cost = costOf(item);
    const fit = budgetFit(cost, opts.budgetDiv);
    if (opts.onlyAffordable && (fit.kind === "over" || fit.kind === "unknown") && !opts.keep(item)) hidden[fit.kind] += 1;
    else shown.push({ item, cost, fit });
  }
  // Array.sort is stable, so the caller's ranking (EV) is kept inside a budget group
  shown.sort((a, b) => FIT_ORDER[a.fit.kind] - FIT_ORDER[b.fit.kind]);
  const tiers: readonly TierKey[] = [...COST_TIERS, "incomplete"];
  const groups = tiers.map((tier) => ({ tier, rows: shown.filter((r) => r.cost.tier === tier) })).filter((g) => g.rows.length > 0);
  return { groups, hidden };
}
