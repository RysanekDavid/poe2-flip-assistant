import { compareWithBuying, craftCost, FINISHED_ONE, plainGoal, type BuyComparison, type FinishedEnd, type PlainGoal } from "./buyCompare";
import { COST_BOUND } from "./restart";
import { closeCallsOf, type CloseCall } from "./closeCalls";
import { lastTouch } from "./finishing";
import { startFacts, type StartFacts } from "./startFacts";
import { bestRoute, buildWorlds, buyingCost, choicesAt, finishedBy, solveRoutes, timeWorth, walkStartOf, type Alternative, type KnownPlans, type PlanInput, type Route, type Worlds } from "./plan";
import { planChain } from "./chain";
import { amountOf, resultsOf, type ItemValue, type Valuer } from "./prices";
import { StateCapError } from "./graph";
import type { EngineState } from "./types";
import { sellerOf, walkStats, type WalkStats } from "./walks";

/** What to do, how sure that is, and what is missing when nothing can be said. */

export type Verdict =
  | { kind: "craft"; route: Route }
  /** The best thing to do with the start is to sell it as it is: nothing is crafted. */
  | { kind: "sell-as-is"; route: Route }
  /** `unchecked`: unpriced materials that could change the answer, in more items than can be solved. */
  | { kind: "buy"; price: number; unchecked: readonly string[] }
  /** All prices are known and no route pays. */
  | { kind: "skip"; route: Route; unchecked: readonly string[] }
  | { kind: "unknown"; missing: readonly string[]; breakEven: BreakEven | null };

export interface BreakEven {
  /** What the number is a price of. */
  of: string;
  value: number;
}

export interface CraftPlan {
  worlds: Worlds;
  routes: readonly Route[];
  verdict: Verdict;
  /** The route the details below describe: the best one with a price. */
  best: Route | null;
  stats: WalkStats | null;
  /** Own use with a `finishedMarket`: the finished item against what is for sale. */
  buying: BuyComparison | null;
  /** What each priced start needs and brings, in the order of `routes`. */
  facts: readonly StartFacts[];
  alternatives: readonly Alternative[];
  /** Empty when no other reading changes the start, the first action or the verdict; null = not checked. */
  closeCalls: readonly CloseCall[] | null;
  /** Materials nobody priced that kept a legal action out of the plan. */
  unpriced: readonly string[];
  /** The first and the last plan solved per world, for further questions about the same worlds and sale values: all of them fill a gigabyte. */
  plans: KnownPlans;
}

export interface PlanOptions {
  walks?: number;
  seed?: number;
  /** Re-solve with other odds, rule readings and trading times. Each reading costs one more build or solve. */
  closeCalls?: boolean;
}

const DEFAULT_WALKS = 20_000;
/** Below this a profit is noise from the solver's own tolerance. */
export const SOME = 1e-3;
const FAR = 100_000;

const freeWorlds = new WeakMap<Worlds, Worlds | "too many items">();

/** The extra materials can multiply the items; then the question stays open, and the verdict says so. */
function buildFree(input: PlanInput): Worlds | "too many items" {
  try {
    return buildWorlds(input, { unpriced: "free" });
  } catch (e) {
    if (e instanceof StateCapError) return "too many items";
    throw e;
  }
}

/** The same items with every unpriced material given away: what nobody could beat. Shared like `worlds` is. */
function freeWorld(input: PlanInput, worlds: Worlds): Worlds | "too many items" {
  const made = freeWorlds.get(worlds) ?? buildFree(input);
  freeWorlds.set(worlds, made);
  return made;
}

export const unpricedIn = (worlds: Worlds): string[] => [...new Set([...worlds.values()].flatMap((w) => w.graph.unpriced))].sort();

type Named = (s: EngineState, v: ItemValue) => boolean;

const isNamed = (input: PlanInput, s: EngineState): boolean => resultsOf(input.spec, s).length > 0;
const isFull = (input: PlanInput, s: EngineState): boolean => resultsOf(input.spec, s).some((r) => r.full);

/** Finished items nobody priced: their value decides everything, so nothing may stand in for it. */
const unpricedFull = (input: PlanInput, worlds: Worlds): boolean => [...worlds.values()].some((w) => {
  const valueOf = input.valuer(w.ctx.target);
  return w.graph.states.some((s) => valueOf(s).value == null && isFull(input, s));
});

/** An item's value if its unpriced part brought `price`, or as much of it as its upper bound allows. */
function filledIn(v: ItemValue, price: number): ItemValue {
  const [known, share] = [v.value ?? 0, v.unknownShare ?? (v.value == null ? 1 : 0)];
  return { value: Math.min(known + share * price, v.atMost ?? Infinity), unknown: [] };
}

/** Expected profit if the unpriced items picked by `which` brought `price` (or their upper bound). */
function profitAt(input: PlanInput, worlds: Worlds, which: Named, price: number): number {
  const valuer: PlanInput["valuer"] = (t) => {
    const known = input.valuer(t);
    return (s) => {
      const v = known(s);
      return v.unknown.length > 0 && which(s, v) ? filledIn(v, price) : v;
    };
  };
  // whether anything pays does not depend on what time is worth
  return Math.max(-Infinity, ...solveRoutes({ ...input, valuer, rate: 0 }, worlds).map((r) => r.net ?? -Infinity));
}

/**
 * The lowest price of the unpriced items at which the best start breaks even; null when no price
 * does. Profit rises with that price, so a bisection on it is safe.
 */
export function breakEvenSale(input: PlanInput, worlds: Worlds, which: Named = (s) => isFull(input, s)): number | null {
  if (profitAt(input, worlds, which, FAR) <= SOME) return null;
  let [low, high] = [0, 1];
  while (profitAt(input, worlds, which, high) <= 0) [low, high] = [high, high * 2];
  while (high - low > 1e-3 * high) {
    const mid = (low + high) / 2;
    if (profitAt(input, worlds, which, mid) > 0) high = mid;
    else low = mid;
  }
  return high;
}

function verdictForSale(input: PlanInput, worlds: Worlds, routes: readonly Route[], best: Route | null): Verdict {
  const noStart = routes.filter((r) => r.net == null);
  if (unpricedFull(input, worlds)) {
    const value = best ? breakEvenSale(input, worlds) : null;
    return { kind: "unknown", missing: ["what the finished item sells for", ...noStart.map((r) => `price of: ${r.start.label}`)], breakEven: value == null ? null : { of: "the finished item", value } };
  }
  if (!best) {
    const top = [...routes].sort((a, b) => b.value - a.value)[0];
    return { kind: "unknown", missing: noStart.map((r) => `price of: ${r.start.label}`), breakEven: top ? { of: top.start.label, value: top.value } : null };
  }
  // before the profit: a start that sells for more than it is charged at is a sale, not a craft
  if (best.first.id === "sell" && (best.start.owned || best.net! > SOME)) return { kind: "sell-as-is", route: best };
  if (best.net! > SOME) return { kind: "craft", route: best };
  return noProfit(input, worlds, noStart, best);
}

/** No priced route pays: an unpriced start, material or result could still be the one that does. */
function noProfit(input: PlanInput, worlds: Worlds, noStart: readonly Route[], best: Route): Verdict {
  const cheaper = [...noStart].sort((a, b) => b.value - a.value)[0];
  if (cheaper && cheaper.value > SOME) return { kind: "unknown", missing: [`price of: ${cheaper.start.label}`], breakEven: { of: cheaper.start.label, value: cheaper.value } };
  const unpriced = unpricedIn(worlds);
  const given = unpriced.length > 0 ? freeWorld(input, worlds) : null;
  if (given instanceof Map) {
    const free = Math.max(...solveRoutes({ ...input, rate: 0 }, given).map((r) => r.net ?? -Infinity));
    if (free > SOME) return { kind: "unknown", missing: unpriced.map((id) => `price of: ${id}`), breakEven: { of: "all unpriced materials of one craft together", value: free } };
  }
  // lesser results without a price counted for nothing so far; a "no" must hold whatever they bring
  const lesser: Named = (s, v) => v.unknown.length > 0 && isNamed(input, s);
  const enough = breakEvenSale(input, worlds, lesser);
  if (enough != null) return { kind: "unknown", missing: ["what the lesser results sell for"], breakEven: { of: "each of the lesser results", value: enough } };
  return { kind: "skip", route: best, unchecked: given === "too many items" ? unpriced : [] };
}

/**
 * An owned item nobody can price: whether to finish it or to start with a new base depends on what it
 * would sell for, so the answer is that turning point. None when a new base is better anyway.
 */
function ownedUnpriced(routes: readonly Route[], best: Route | null): Verdict | null {
  const own = routes.filter((r) => r.start.owned && r.net == null && r.solution.feasible).sort((a, b) => b.value - a.value)[0];
  if (!own || !best?.solution.feasible) return null;
  const turning = own.value - best.net!;
  return turning <= SOME ? null : { kind: "unknown", missing: [`price of: ${own.start.label}`], breakEven: { of: `${own.start.label}: finish it if it would sell for less than this, start with ${best.start.label} if for more`, value: turning } };
}

/** What would have to be known for a goal that nothing priced leads to. */
const unreached = (unpriced: readonly string[]): string[] => (unpriced.length > 0 ? unpriced.map((id) => `price of: ${id}`) : [`a way to this item for less than ${COST_BOUND.toLocaleString("en-US")} div`]);

/** Own use: a goal out of reach has no end to walk to, unless the item can be bought instead. */
const hasEnd = (input: PlanInput, r: Route): boolean => input.goal === "sell" || r.solution.feasible || (input.buyFinished != null && amountOf(input.buyFinished) != null);

function verdictForUse(input: PlanInput, worlds: Worlds, routes: readonly Route[], best: Route | null): Verdict {
  const ask = input.buyFinished ? amountOf(input.buyFinished) : null;
  // both sides with the time they take: a craft that is cheaper in money alone can still cost the player more
  const buy = buyingCost(input);
  const { rate, buying } = timeWorth(input);
  const minute = rate * buying;
  const open = ownedUnpriced(routes, best);
  if (open) return open;
  if (!best) return { kind: "unknown", missing: routes.some((r) => r.price != null) ? unreached(unpricedIn(worlds)) : routes.map((r) => `price of: ${r.start.label}`), breakEven: null };
  // a goal in its own right: nobody asked what buying the item costs, so there is nothing to compare with
  if (input.buyFinished === undefined) return { kind: "craft", route: best };
  if (ask == null || buy == null) return { kind: "unknown", missing: ["what the finished item costs to buy"], breakEven: best.solution.feasible ? { of: FINISHED_ONE, value: -best.net! - minute } : null };
  if (best.solution.feasible && -best.net! < buy - SOME) return { kind: "craft", route: best };
  const unpriced = unpricedIn(worlds);
  const given = unpriced.length > 0 ? freeWorld(input, worlds) : null;
  const free = given instanceof Map ? bestRoute(solveRoutes(input, given)) : null;
  if (free?.solution.feasible && -free.net! < buy - SOME) return { kind: "unknown", missing: unpriced.map((id) => `price of: ${id}`), breakEven: { of: "all unpriced materials of one craft together", value: buy + free.net! } };
  return { kind: "buy", price: ask, unchecked: given === "too many items" ? unpriced : [] };
}

/** The finished items a plan ends on. */
function finishedEnds(input: PlanInput, { world: { graph: { states }, ctx: { target } } }: Route, stats: WalkStats): FinishedEnd[] {
  const finished = finishedBy(input, target);
  return stats.ends.map((e) => ({ state: states[e.state]!, share: e.share })).filter((e) => finished(e.state));
}

/** The cheapest way to an item that just meets the goal; null where the plan pays for nothing beyond that. */
function plainOf(input: PlanInput, best: Route, worlds: Worlds, options: PlanOptions): PlainGoal | null {
  if (!input.finishedMarket || input.plain || !(best.spent!.extras > 0)) return null;
  const asked = { ...input, plain: true };
  const routes = solveRoutes(asked, worlds).filter((r) => hasEnd(asked, r));
  const { stats } = detailsOf(asked, worlds, routes, { ...options, closeCalls: false });
  const plain = bestRoute(routes);
  return plain?.spent && stats ? plainGoal(input.finishedMarket, plain.world.ctx.target, finishedEnds(asked, plain, stats), craftCost(plain.spent, timeWorth(input))) : null;
}

/** What the plan's finished items would cost to buy, if anybody measured that. */
function buyingOf(input: PlanInput, best: Route | null, stats: WalkStats | null, worlds: Worlds, options: PlanOptions): BuyComparison | null {
  if (!input.finishedMarket || !best?.spent || !stats || !best.solution.feasible) return null;
  return compareWithBuying(input.finishedMarket, best.world.ctx.target, finishedEnds(input, best, stats), best.spent, timeWorth(input), plainOf(input, best, worlds, options));
}

/** A cheapest way to a goal is worth taking only if buying costs more, in money and time; where nobody knows that, there is no verdict. */
function afterBuying(verdict: Verdict, buying: BuyComparison | null, worlds: Worlds): Verdict {
  if (!buying || verdict.kind !== "craft" || buying.decision === "craft") return verdict;
  if (buying.decision === "not-measured") return { kind: "unknown", missing: ["what a finished one like it costs to buy"], breakEven: { of: FINISHED_ONE, value: buying.plain?.worthPaying ?? buying.worthPaying } };
  const { same, stronger } = buying;
  const price = Math.min(...[same, stronger].flatMap((x) => (x && x.value <= buying.worthPaying ? [x.value] : [])));
  return { kind: "buy", price, unchecked: [...new Set([...worlds.values()].flatMap((w) => w.graph.unpricedNames))] };
}

/** `worlds` can be shared by plans that differ only in what items sell for, e.g. two base types. */
export function planCraft(input: PlanInput, options: PlanOptions = {}, worlds = buildWorlds(input)): CraftPlan {
  const plans: KnownPlans = new Map();
  // what no route finishes has no cost: the solver's bound is not one
  const routes = solveRoutes(input, worlds, plans).map((r) => (hasEnd(input, r) ? r : { ...r, net: null, spent: null }));
  const best = bestRoute(routes);
  const verdict = input.goal === "sell" ? verdictForSale(input, worlds, routes, best) : verdictForUse(input, worlds, routes, best);
  const details = detailsOf(input, worlds, routes, options, plans);
  for (const [world, list] of plans) plans.set(world, list.length > 2 ? [list[0]!, list[list.length - 1]!] : list);
  const buying = buyingOf(input, best, details.stats, worlds, options);
  return { worlds, routes, verdict: afterBuying(verdict, buying, worlds), best, buying, facts: routes.flatMap((r) => (r.net == null ? [] : [startFacts(input, r)])), ...details, unpriced: unpricedIn(worlds), plans };
}

/** The numbers of the best route: budget, misses, alternatives, and how firm its first action is. */
export function detailsOf(input: PlanInput, worlds: Worlds, routes: readonly Route[], options: PlanOptions, plans: KnownPlans = new Map()): Pick<CraftPlan, "stats" | "alternatives" | "closeCalls"> {
  const best = bestRoute(routes);
  if (!best) return { stats: null, alternatives: [], closeCalls: null };
  const { world, solution, state } = best;
  const { graph, ctx } = world;
  const valueOf = input.valuer(ctx.target);
  const on = { isFull: (i: number) => isFull(input, graph.states[i]!), sell: sellerOf(valueOf, graph.states), keep: (s: number) => lastTouch(graph, solution, valueOf, input.runes, s)?.cost ?? 0 };
  return {
    stats: walkStats(planChain(graph, solution, [state]), solution, walkStartOf(best), on, options.walks ?? DEFAULT_WALKS, options.seed ?? 1),
    alternatives: choicesAt(graph, solution, state).slice(1),
    closeCalls: options.closeCalls === false ? null : closeCallsOf(input, worlds, routes, plans),
  };
}
