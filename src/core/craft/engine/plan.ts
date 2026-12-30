import type { CraftCatalog } from "../../tools/craftmoves/catalog";
import { createActionCtx, DEFAULT_SCOPE, type ActionCtx, type SearchScope } from "./actions";
import type { FinishedMarket, TimeWorth } from "./buyCompare";
import { expectedTotal, planChain } from "./chain";
import { compileTarget, type CompiledTarget } from "./compile";
import { earningsOf, RARELY, rateOf, solveAtRate, solveForRate, type Earnings } from "./effort";
import { buildGraph, DEFAULT_STATE_CAP, type Graph } from "./graph";
import { HANDLING, type HandlingTimes } from "./handling";
import { amountOf, fillSockets, resultsOf, type EngineQuote, type MaterialPrices, type SocketFill, type Valuer } from "./prices";
import { exitFacts, solveOnce, solveWithRestart, worstRestart, type ExitFacts, type Goal, type GoalInput, type RestartSolution, type Outlook } from "./restart";
import { PESSIMISTIC_RULES, type RuleOptions } from "./ruleOptions";
import { actionValue } from "./solve";
import { allSlots, slotInfo, stateId } from "./state";
import type { TargetSpec } from "./target";
import type { EngineState } from "./types";
import type { ListedSupply } from "./supply";
import type { WalkStart } from "./walks";
import type { ClassWeights } from "./weights";

/** From prices and odds to solved routes, one per way to start. The verdict is in verdict.ts. */

export interface StartOption {
  id: string;
  label: string;
  /** Decides what the item can roll, so starts of different item levels are planned on different pools. */
  ilvl: number;
  state: EngineState;
  /**
   * What starting this way costs. An item the player already owns costs what it would SELL for:
   * crafting on it gives that money up.
   */
  price: EngineQuote;
  owned?: boolean;
  /** Bought with at least this on its wanted mod ("120%+"), where that is narrower than the mod's tier. */
  boughtMinimum?: number;
  /** The listings behind `price`, where somebody read them. */
  supply?: ListedSupply;
}

/** What finished items are asked at, for a goal whose better versions are worth more to the player. */
export interface ItemWorth {
  of: (t: CompiledTarget) => Valuer;
  /** The plainest finished item: only what an item is worth beyond it counts. */
  over: number;
}

export interface PlanInput {
  cat: CraftCatalog;
  /** Its item level is only a default: every start brings its own. */
  spec: TargetSpec;
  weights: ClassWeights;
  goal: Goal;
  prices: MaterialPrices;
  /** Built per compiled target, because a valuer reads the target's tiers. */
  valuer: (t: CompiledTarget) => Valuer;
  starts: readonly StartOption[];
  /**
   * Own use: what the finished item costs to buy. Left out, the goal stands on its own and the plan is
   * just the cheapest way to it; null or an unknown quote means "asked, but nobody knows".
   */
  buyFinished?: EngineQuote | null;
  /** Own use: prices the whole finished item, on top of the extras with a worth of their own. */
  worth?: ItemWorth;
  /** Own use: goes into every free socket of the finished item. Left out, the sockets stay empty. */
  runes?: SocketFill;
  /** Own use: true counts no extras at all, so the plan is the cheapest way to an item that just meets the goal. */
  plain?: boolean;
  /** Own use, instead of `buyFinished`: measured asks to hold the finished item against once the plan stands. */
  finishedMarket?: FinishedMarket;
  /** Own use: good enough to stop, extras not counted. Default: a result the target marks full or acceptable. */
  acceptable?: (s: EngineState, t: CompiledTarget) => boolean;
  rules?: RuleOptions;
  scope?: SearchScope;
  stateCap?: number;
  times?: HandlingTimes;
  /** Outlook of an item from an earlier plan, or null to work it out. */
  known?: (s: EngineState, ilvl: number) => Outlook | null;
  /**
   * Sell: a fixed worth of a second for every start, instead of what each start earns. Own use: what
   * a second of the player's own handling is worth; without it only money counts, and a plan may well
   * roll thousands of the cheapest bases to save a little.
   */
  rate?: number;
}

export interface WorldOptions {
  rules?: RuleOptions;
  wantedScale?: number;
  unpriced?: "exclude" | "free";
  /** Limits the work to some items; the rest take their outlook from `PlanInput.known`. */
  expand?: (s: EngineState, ilvl: number) => boolean;
}

/** Everything that does not depend on what items sell for: odds, legal actions, reachable items. */
export interface World {
  ilvl: number;
  ctx: ActionCtx;
  graph: Graph;
}

/** One world per item level among the starts, highest first. */
export type Worlds = ReadonlyMap<number, World>;

type WorldInput = Omit<PlanInput, "valuer" | "goal">;

export function buildWorld(input: WorldInput, options: WorldOptions = {}, ilvl = input.spec.ilvl, like?: World): World {
  const target = compileTarget({ cat: input.cat, spec: { ...input.spec, ilvl }, weights: input.weights, ...(options.wantedScale ? { wantedScale: options.wantedScale } : {}) });
  const ctx = createActionCtx(target, options.rules ?? input.rules ?? PESSIMISTIC_RULES, input.scope ?? DEFAULT_SCOPE);
  const { expand } = options;
  const graph = buildGraph(ctx, input.prices, input.starts.filter((s) => s.ilvl === ilvl).map((s) => s.state), {
    stateCap: input.stateCap ?? DEFAULT_STATE_CAP, unpriced: options.unpriced ?? "exclude", times: input.times ?? HANDLING, ...(like ? { like: like.graph } : {}), ...(expand ? { expand: (s: EngineState) => expand(s, ilvl) } : {}),
  });
  return { ilvl, ctx, graph };
}

export function buildWorlds(input: WorldInput, options: WorldOptions = {}): Worlds {
  const worlds = new Map<number, World>();
  for (const ilvl of [...new Set(input.starts.map((s) => s.ilvl))].sort((a, b) => b - a)) worlds.set(ilvl, buildWorld(input, options, ilvl, [...worlds.values()].pop()));
  return worlds;
}

export interface Alternative {
  /** Action id, or the way out ("sell", "stop", "new-base", "buy", "use"). */
  id: string;
  label: string;
  value: number;
  /** How much worse than the best choice, in Divine Orbs. */
  worse: number;
}

/**
 * Money and seconds of handling per finished item, every base bought on the way included. The plan and
 * its cost never count on selling a miss: `misses` says what the same plan's misses could bring on top.
 */
export interface Spent {
  money: number;
  seconds: number;
  misses: { money: number; seconds: number };
  /** Worth of the welcome extras a finished item comes with, on average. Not taken off `money`. */
  extras: number;
}

export interface Route {
  start: StartOption;
  world: World;
  state: number;
  /** Null when nobody knows what this start costs. */
  price: number | null;
  /** What the start is worth under best play, before its price. Also the most it may cost. */
  value: number;
  /** Sell: expected profit of one base. Own use: minus the expected cost, priced time included. Null without a price. */
  net: number | null;
  /** Sell only: profit and time per base. Null without a price. */
  earnings: Earnings | null;
  /** Own use: what one finished item takes. Null for selling and without a price. */
  spent: Spent | null;
  solution: RestartSolution;
  first: Alternative;
}

/**
 * What routes are ranked by: profit per second for a start that can be bought again, plain profit for
 * an owned item, minus the cost for own use. A loss is not divided by its time: a slow loss is no
 * better than a quick one.
 */
export const scoreOf = (r: Route): number => (r.net == null ? -Infinity : r.earnings && !r.start.owned && r.net > 0 ? rateOf(r.earnings) : r.net);

const EXIT_LABEL = { sell: "sell it as it is", stop: "drop it, it brings nothing", use: "keep it, it is good enough", "new-base": "give it up and take a new base", buy: "stop crafting and buy the finished item", known: "as planned before" } as const;

/** Is an item good enough to stop at: by the caller's own test, or by the target's results. */
export const finishedBy = ({ acceptable, spec }: Pick<PlanInput, "acceptable" | "spec">, target: CompiledTarget): ((s: EngineState) => boolean) =>
  acceptable ? (s) => acceptable(s, target) : (s) => resultsOf(spec, s).some((r) => r.full || r.acceptable);

/**
 * Own use: what giving an item up returns. Nothing, for a miss: a plan that counts on its misses rolls
 * and sells cheap bases by the hundred as soon as they seem to pay, and then its cost hangs on sales
 * nobody has shown. Only an item the player owned to begin with is still worth what it was, and only
 * in its own plan: a bought base in the same state can't be sold back for that.
 */
function keptWorth(start: StartOption | null): Valuer {
  const [own, worth] = start?.owned ? [stateId(start.state), amountOf(start.price) ?? 0] : [null, 0];
  return (s) => ({ value: stateId(s) === own ? worth : 0, unknown: [] });
}

/** What a finished item is worth to the player beyond a plain one: the extras with a worth, and what asks say of the rest. */
const extrasIn = (target: CompiledTarget, worth?: ItemWorth): ((s: EngineState) => number) => {
  const valueOf = worth?.of(target);
  // a part nobody priced counts as nothing here, so better versions are never worth more than somebody asked
  const beyond = (s: EngineState): number => (valueOf ? Math.max(0, (valueOf(s).value ?? 0) - worth!.over) : 0);
  return (s) => allSlots(s).reduce((n, t) => {
    const i = slotInfo(t);
    return i.kind === "mod" ? n + (target.classes.get(i.classId)!.spec?.worth ?? 0) : n;
  }, beyond(s));
};

/** The answer to the same question at other prices. */
export interface NearAnswer {
  rate: number;
  /** What it does with every item, by item level. */
  choices: ReadonlyMap<number, Int32Array>;
}

export const nearAnswer = (best: Route | null, plans: KnownPlans): NearAnswer | null =>
  best?.earnings ? { rate: rateOf(best.earnings), choices: new Map([...plans].flatMap(([w, list]) => (list.length > 0 ? [[w.ilvl, list[list.length - 1]!.policy] as const] : []))) } : null;

/** Own use: what a second of the player's time is worth, and what buying one item takes of it. */
export const timeWorth = ({ rate = 0, times = HANDLING }: PlanInput): TimeWorth => ({ rate, buying: times.buy });

/** Own use: what the finished item costs to buy, the time that takes included. Null when nobody knows. */
export function buyingCost(input: PlanInput): number | null {
  const ask = input.buyFinished ? amountOf(input.buyFinished) : null;
  const { rate, buying } = timeWorth(input);
  return ask == null ? null : ask + rate * buying;
}

/** `start`: the one the plan is for; it matters to an owned item only. */
export const goalOf = (input: PlanInput, { ilvl, ctx: { target } }: World, start: StartOption | null = null): GoalInput => {
  const { known } = input;
  return {
    goal: input.goal,
    valueOf: input.goal === "sell" ? input.valuer(target) : keptWorth(start),
    buyFinished: buyingCost(input),
    times: input.times ?? HANDLING,
    ...(input.goal === "own-use" && input.rate != null ? { timePrice: input.rate } : {}),
    ...(known ? { known: (s: EngineState) => known(s, ilvl) } : {}),
    acceptable: finishedBy(input, target),
    ...(input.goal === "own-use" && !input.plain && !input.acceptable && (input.worth || input.spec.classes.some((c) => c.worth)) ? { extrasOf: extrasIn(target, input.worth) } : {}),
    ...(input.runes ? { runesOf: (s: EngineState) => fillSockets(input.runes!, s.sockets)?.cost ?? 0 } : {}),
  };
};

/** What a walk through this route's plan begins with. */
export const walkStartOf = ({ start, state, price, earnings }: Route): WalkStart => {
  if (price == null) throw new Error(`craft engine: ${start.id} has no price, so no budget`);
  return { state, price, again: earnings != null && earnings.sold > RARELY && !start.owned, oneOff: start.owned === true };
};

/** Every choice in a state, best first. */
export function choicesAt(graph: Graph, sol: RestartSolution, state: number): Alternative[] {
  const exit = sol.exits[state]!;
  const all = [
    { id: exit.kind, label: EXIT_LABEL[exit.kind], value: exit.value, tie: 1 },
    ...graph.edges[state]!.map((e) => ({ id: e.action.id, label: e.action.materials.map((m) => m.label).join(" + ") || e.action.label, value: actionValue(e, sol.value, state, sol.rate), tie: 0 })),
  ];
  const best = Math.max(...all.map((a) => a.value));
  // the policy's own rule for ties: leave the item alone unless acting gains something
  const chosen = sol.policy[state]! < 0 ? exit.kind : graph.edges[state]![sol.policy[state]!]!.action.id;
  return all.map(({ id, label, value }) => ({ id, label, value, worse: best - value })).sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen) || b.value - a.value);
}

interface Solved {
  world: World;
  facts: ExitFacts;
  /** What items really sell for, also where the plan doesn't count on it. */
  saleOf: Valuer;
}

/** `next`: own use, the route a given-up item is followed by; the start itself for a bought base. */
function routeOf(solved: Solved, start: StartOption, state: number, solution: RestartSolution, next: Route | null = null): Route {
  const { world, facts } = solved;
  const { graph } = world;
  const price = amountOf(start.price);
  const first = choicesAt(graph, solution, state)[0]!;
  const base = { start, world, state, price, spent: null, solution, first };
  if (facts.goal === "own-use") {
    const value = solution.value[state]!;
    if (price == null) return { ...base, value, net: null, earnings: null };
    const net = value - price - (start.owned ? 0 : facts.timePrice * facts.times.buy);
    const { seconds, misses, extras } = onTheWay(solved, solution, state, start.owned ? next?.spent ?? NOTHING_SPENT : null);
    return { ...base, value, net, earnings: null, spent: { money: extras - net - facts.timePrice * seconds, seconds, misses, extras } };
  }
  const e = earningsOf(graph, solution, facts, { state, price: price ?? 0 });
  return { ...base, value: e.perBase + (price ?? 0), net: price == null ? null : e.perBase, earnings: price == null ? null : e };
}

const NOTHING_SPENT: Spent = { money: 0, seconds: 0, misses: { money: 0, seconds: 0 }, extras: 0 };

/** Handling time and misses up to one finished item. `next`: what follows an item that can't be bought again. */
function onTheWay({ world: { graph }, facts: { times, timePrice, sale, extras }, saleOf }: Solved, sol: RestartSolution, state: number, next: Spent | null): Omit<Spent, "money"> {
  const chain = planChain(graph, sol, [state]);
  const at = (of: (s: number) => number, count: "seconds" | "none", kind = "new-base"): number => expectedTotal(chain, (s) => (sol.exits[s]!.kind === kind ? of(s) : 0), count)[state]!;
  const isWorthIt = (money: number): boolean => money > timePrice * times.sell;
  const missOf = (s: number): number => saleOf(graph.states[s]!).value ?? 0;
  // an owned item that is given up is sold as part of the plan
  const once = {
    seconds: at((s) => (isWorthIt(sale[s]!) ? times.sell : 0), "seconds") + at(() => times.buy, "none", "buy"),
    money: at((s) => (!isWorthIt(sale[s]!) && isWorthIt(missOf(s)) ? missOf(s) : 0), "none"),
    selling: at((s) => (!isWorthIt(sale[s]!) && isWorthIt(missOf(s)) ? times.sell : 0), "none"),
  };
  const again = at(() => 1, "none");
  const all = (first: number, later: number): number => (next ? first + again * later : first / Math.max(1e-9, 1 - again));
  return { seconds: all(once.seconds + (next ? 0 : times.buy), next?.seconds ?? 0), misses: { money: all(once.money, next?.misses.money ?? 0), seconds: all(once.selling, next?.misses.seconds ?? 0) }, extras: all(at((s) => extras[s]!, "none", "use"), next?.extras ?? 0) };
}

const startState = ({ graph }: World, start: StartOption): number => {
  const state = graph.index.get(stateId(start.state));
  if (state === undefined) throw new Error(`craft engine: start ${start.id} is not in the graph`);
  return state;
};

/** Plans already solved per world: a safe place for the next search to begin. */
export type KnownPlans = Map<World, RestartSolution[]>;

/** Every start with the plan that suits it. An owned item is one of a kind: its time costs nothing. */
function sellRoutes(input: PlanInput, solvedOf: (s: StartOption) => Solved, plans: KnownPlans): Route[] {
  return input.starts.map((s) => {
    const solved = solvedOf(s);
    const { world: { graph }, facts } = solved;
    const known = plans.get(solved.world) ?? [];
    if (known.length === 0) known.push(solveAtRate(graph, facts, input.rate ?? 0));
    plans.set(solved.world, known);
    const [state, price] = [startState(solved.world, s), amountOf(s.price)];
    const fixed = input.rate != null || s.owned || price == null;
    return routeOf(solved, s, state, fixed ? known[0]! : solveForRate(graph, facts, { state, price }, known));
  });
}

/** Own use: one plan per start. A bought base can be bought again when it fails; an owned item can't. */
function useRoutes(input: PlanInput, solvedOf: (s: StartOption) => Solved): Route[] {
  const warm = new Map<World, RestartSolution>();
  const keep = (world: World, sol: RestartSolution): RestartSolution => {
    warm.set(world, sol);
    return sol;
  };
  const bought = input.starts.flatMap((start) => {
    const price = amountOf(start.price);
    if (start.owned || price == null) return [];
    const solved = solvedOf(start);
    const state = startState(solved.world, start);
    return [routeOf(solved, start, state, keep(solved.world, solveWithRestart(solved.world.graph, solved.facts, { state, price }, warm.get(solved.world))))];
  });
  const next = bestRoute(bought);
  // an owned item, or one without a price: giving it up leads to the best of the bought ones
  const single = (start: StartOption): Route => {
    const solved = solvedOf(start);
    const fallback = Math.max(worstRestart(solved.facts), next?.solution.restart ?? -Infinity);
    return routeOf(solved, start, startState(solved.world, start), keep(solved.world, solveOnce(solved.world.graph, solved.facts, fallback, warm.get(solved.world)?.policy)), next);
  };
  const singles = input.starts.filter((s) => s.owned || amountOf(s.price) == null).map(single);
  return [...singles.filter((r) => r.start.owned), ...bought, ...singles.filter((r) => !r.start.owned)];
}

function solvedBy(input: PlanInput, worlds: Worlds): (s: StartOption) => Solved {
  const shared = new Map<string, Solved>();
  return (s) => {
    const world = worlds.get(s.ilvl);
    if (!world) throw new Error(`craft engine: no item pool was built for item level ${s.ilvl} (${s.id})`);
    const key = input.goal === "own-use" && s.owned ? s.id : `${s.ilvl}`;
    const made = shared.get(key) ?? { world, facts: exitFacts(world.graph, goalOf(input, world, s)), saleOf: input.valuer(world.ctx.target) };
    shared.set(key, made);
    return made;
  };
}

export function solveRoutes(input: PlanInput, worlds: Worlds, plans: KnownPlans = new Map()): Route[] {
  const solvedOf = solvedBy(input, worlds);
  return input.goal === "sell" ? sellRoutes(input, solvedOf, plans) : useRoutes(input, solvedOf);
}

/**
 * The best priced route. An owned item comes first when selling: the question is what to do with IT,
 * and its plain profit can't be compared with a profit per hour.
 */
export function bestRoute(routes: readonly Route[]): Route | null {
  const priced = routes.filter((r) => r.net != null);
  const own = priced.filter((r) => r.start.owned && r.earnings);
  return (own.length > 0 ? own : priced).reduce<Route | null>((a, b) => (a == null || scoreOf(b) > scoreOf(a) ? b : a), null);
}

/**
 * The same winner as `bestRoute(solveRoutes(...))` without the best plan of every other start: time is
 * priced at the best rate found so far, and as long as some start still gains at that price it earns
 * more, so the price goes up to its rate. What any plan earns is a safe place to begin, so with a
 * `near` answer the search starts from the plans that are best at its rate; it ends the same way.
 */
export function solveBest(input: PlanInput, worlds: Worlds, plans: KnownPlans = new Map(), near: NearAnswer | null = null): Route | null {
  const priced = input.starts.filter((s) => amountOf(s.price) != null);
  if (input.goal !== "sell" || priced.some((s) => s.owned)) return bestRoute(solveRoutes(input, worlds, plans));
  const solvedOf = solvedBy(input, worlds);
  const planAt = (s: StartOption, rate: number): RestartSolution => {
    const { world, facts } = solvedOf(s);
    const known = plans.get(world) ?? [];
    plans.set(world, known);
    const hit = known.find((x) => x.rate === rate);
    if (hit) return hit;
    const made = solveAtRate(world.graph, facts, rate, known[known.length - 1]?.policy ?? near?.choices.get(world.ilvl));
    known.push(made);
    return made;
  };
  const routeAt = (s: StartOption, rate: number): Route => routeOf(solvedOf(s), s, startState(solvedOf(s).world, s), planAt(s, rate));
  const bestAt = (rate: number): Route | null => bestRoute(priced.map((s) => routeAt(s, rate)));
  const guess = near && near.rate > 0 ? bestAt(near.rate) : null;
  let best = guess && scoreOf(guess) > 0 ? guess : bestAt(0);
  for (let rate = best ? scoreOf(best) : 0; best && rate > 0; ) {
    const next = bestAt(rate);
    if (!next || scoreOf(next) <= rate * (1 + 1e-6)) return next && next.start.id === best.start.id ? next : best;
    [best, rate] = [next, scoreOf(next)];
  }
  return best;
}
