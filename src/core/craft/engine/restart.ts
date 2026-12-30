import { expectedTotal, planChain } from "./chain";
import type { Graph } from "./graph";
import { amountOf, type EngineQuote, type Valuer } from "./prices";
import { solve, type Exit, type Solution } from "./solve";
import type { HandlingTimes } from "./handling";
import type { EngineState } from "./types";

/**
 * What an item brings when the crafter is done with it, and the own-use goal: the value of starting
 * over is part of the plan it depends on, because a base given up costs the NEXT base too. `x` is
 * that value; the right one satisfies x = value of the start(x) - price. (Sell: see effort.ts.)
 *
 * For a fixed plan the start's value is a straight line in x, and the best plan is the highest line,
 * so Newton's method (solve, take the line, jump to where it meets x) lands on the answer in a few
 * solves. It reaches the same root as a bisection, which would need thirty. It begins at a value that
 * is easily too good: there a plan gives up early and is quick to work out, while a plan that would
 * rather craft for ever than start over takes thousands of steps to add up.
 */

export type Goal = "sell" | "own-use";

export interface PricedStart {
  state: number;
  price: number;
}

export interface RestartSolution extends Solution {
  /** Own use: minus the cost of an acceptable item. Sell: 0, every base stands for itself. */
  restart: number;
  /** Own use: false when no route reaches an acceptable item for less than buying it (or the bound). */
  feasible: boolean;
}

/** Own use without a buy price: a craft dearer than this is reported as not possible. */
export const COST_BOUND = 20_000;
const MAX_JUMPS = 60;
const SETTLED = 1e-5;

/**
 * What following a solved plan from one item leads to, taken apart so that it can be priced again
 * when time or starting over is worth something else.
 */
export interface Outlook {
  /** Sales minus materials, and minus the finished item where the plan buys it. */
  money: number;
  /** Handling time, the sale included. */
  seconds: number;
  /** Chance that the item is sold. */
  sold: number;
  /** Chance that the plan starts over with a new base (own use). */
  again: number;
}

export interface GoalInput {
  goal: Goal;
  valueOf: Valuer;
  /** Own use: good enough to stop. */
  acceptable: (s: EngineState) => boolean;
  /** Own use: what the finished item costs to buy; null when nobody asked. */
  /** What buying the finished item costs, the time it takes included; null when nobody knows. */
  buyFinished: number | null;
  /** Outlook of an item taken over from another solve, or null to work it out. */
  known?: (s: EngineState) => Outlook | null;
  times: HandlingTimes;
  /** Own use: what a second of the player's handling is worth; 0 counts money only. */
  timePrice?: number;
  /** Own use: what the welcome extras on a finished item are worth to the player. */
  extrasOf?: (s: EngineState) => number;
  /** Own use: what it costs to fill the free sockets of a finished item. */
  runesOf?: (s: EngineState) => number;
}

/** What the ways out of every state depend on, looked up once per graph and goal. */
export interface ExitFacts {
  goal: Goal;
  sale: Float64Array;
  acceptable: readonly boolean[];
  /** Worth of the welcome extras; 0 for everything that is not finished. */
  extras: Float64Array;
  /** Own use: what still goes into an item that is kept; 0 for everything that is not finished. */
  runes: Float64Array;
  buy: number | null;
  /** Items taken over from another solve (`GoalInput.known`); null where there is none. */
  known: ReadonlyArray<Outlook | null>;
  times: HandlingTimes;
  timePrice: number;
}

export const exitFacts = (graph: Graph, { goal, valueOf, acceptable, buyFinished, known, times, timePrice = 0, extrasOf, runesOf }: GoalInput): ExitFacts => ({
  goal,
  times,
  timePrice,
  sale: Float64Array.from(graph.states, (s) => valueOf(s).value ?? 0),
  acceptable: graph.states.map((s) => goal === "own-use" && acceptable(s)),
  extras: Float64Array.from(graph.states, (s) => (goal === "own-use" && extrasOf && acceptable(s) ? extrasOf(s) : 0)),
  runes: Float64Array.from(graph.states, (s) => (goal === "own-use" && runesOf && acceptable(s) ? runesOf(s) : 0)),
  buy: buyFinished,
  known: graph.states.map((s) => known?.(s) ?? null),
});

/** One for the hundreds of thousands of items that bring nothing: every solved plan keeps its ways out. */
const STOP: Exit = { value: 0, kind: "stop" };

/** Every way out of a state, given what starting over is worth (own use) or what a second of handling is (sell). */
export function exitOf(f: ExitFacts, s: number, restart: number, rate = 0): Exit {
  const known = f.known[s];
  if (known) {
    const value = f.goal === "sell" ? known.money - rate * known.seconds : known.money - f.timePrice * known.seconds + restart * known.again;
    return f.goal === "sell" && value <= 0 ? STOP : { value, kind: "known" };
  }
  const sale = f.sale[s]!;
  if (f.goal === "sell") {
    const left = sale - rate * f.times.sell;
    return left > 0 ? { value: left, kind: "sell" } : STOP;
  }
  // where extras are worth more than another whole try, an item without them is not kept
  const kept = f.extras[s]! - f.runes[s]!;
  if (f.acceptable[s] && kept >= restart) return { value: kept, kind: "use" };
  // `sale` is 0 for everything but an item the player owned to begin with (see plan.ts)
  const left = Math.max(0, sale - f.timePrice * f.times.sell);
  const buy = f.buy == null ? -Infinity : left - f.buy;
  return buy >= left + restart ? { value: buy, kind: "buy" } : { value: left + restart, kind: "new-base" };
}

/** Own use with a given restart value: for an item that can't be bought again. */
export function solveOnce(graph: Graph, input: ExitFacts, restart: number, warm?: Int32Array): RestartSolution {
  return { ...solve(graph, graph.states.map((_, s) => exitOf(input, s, restart)), { warm, rate: input.timePrice }), restart, feasible: true };
}

export const worstRestart = (input: ExitFacts): number => -(input.buy ?? COST_BOUND);

/** How many bases' worth the search for the restart value begins with, and grows by where nothing is made for that. */
const FIRST_GUESS = 4;

/** Own use. `near`: the solution for another start of the graph, a good place to begin. */
export function solveWithRestart(graph: Graph, input: ExitFacts, start: PricedStart, near?: RestartSolution): RestartSolution {
  const floor = worstRestart(input);
  // extras can be worth more than the whole craft costs
  const top = input.extras.reduce((a, b) => Math.max(a, b), 0);
  let x = near && near.restart < 0 ? near.restart : Math.max(floor, -FIRST_GUESS * Math.max(start.price, 1));
  let known = near?.policy;
  for (let jump = 0; jump < MAX_JUMPS; jump++) {
    const exits = graph.states.map((_, s) => exitOf(input, s, x));
    const sol = solve(graph, exits, { warm: known, rate: input.timePrice });
    known = sol.policy;
    const now = sol.value[start.state]! - start.price - input.timePrice * input.times.buy;
    // at the floor nothing is made for less
    if (Math.abs(now - x) <= SETTLED || (x === floor && now < x)) return { ...sol, restart: x, feasible: x > floor };
    const again = expectedTotal(planChain(graph, sol, [start.state]), (s) => (exits[s]!.kind === "new-base" ? 1 : exits[s]!.kind === "known" ? input.known[s]!.again : 0), "none")[start.state]!;
    // the line through (x, now) with slope `again` meets x here
    const meet = again < 1 ? x + (now - x) / (1 - again) : now > x ? top : -Infinity;
    // a plan that nearly always starts over gives a line that meets x far too low
    x = Math.max(floor, Math.min(x, -1) * FIRST_GUESS, Math.min(top, meet));
  }
  throw new Error("craft engine: the restart value does not settle");
}
