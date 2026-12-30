import { expectedTotal, planChain } from "./chain";
import type { Graph } from "./graph";
import { exitOf, type ExitFacts, type Outlook, type PricedStart, type RestartSolution } from "./restart";
import { solve } from "./solve";

/**
 * The sell goal has ONE objective, for the steps of a plan and for ranking ways to start: long-run
 * profit per unit of handling time (times in handling.ts). Bases are bought one after the other for
 * ever, so what counts is what a base leaves on average divided by the time it takes.
 *
 * "Profit per item sold" is not used anywhere: selling a miss raises its divisor, so a better plan
 * would score lower. An item the player already owns is one of a kind: no next base waits for the
 * time saved, so its own profit is maximised with time priced at 0.
 */

const MAX_JUMPS = 60;
const SETTLED = 1e-6;

/** One solve with a second of handling worth `rate` div. */
export function solveAtRate(graph: Graph, facts: ExitFacts, rate: number, warm?: Int32Array): RestartSolution {
  return { ...solve(graph, graph.states.map((_, s) => exitOf(facts, s, 0, rate)), { rate, warm }), restart: 0, feasible: true };
}

export interface Earnings {
  /** Money left per base started: sale minus materials minus the base itself. */
  perBase: number;
  /** Handling time per base started, buying and selling included. */
  seconds: number;
  /** Chance that a base ends in a sale. */
  sold: number;
}

/** Profit per second; what plans and starts are ranked by. */
export const rateOf = (e: Earnings): number => e.perBase / e.seconds;

const NOTHING = { money: 0, seconds: 0, sold: 0 } as const;

export function earningsOf(graph: Graph, sol: RestartSolution, facts: ExitFacts, start: PricedStart): Earnings {
  const chain = planChain(graph, sol, [start.state]);
  const end = (s: number): Pick<Outlook, "money" | "seconds" | "sold"> => {
    const { kind } = sol.exits[s]!;
    return kind === "sell" ? { money: facts.sale[s]!, seconds: facts.times.sell, sold: 1 } : kind === "known" ? facts.known[s]! : NOTHING;
  };
  const at = (total: Float64Array): number => total[start.state]!;
  const spent = at(expectedTotal(chain, (s) => -end(s).money, "costs"));
  return { perBase: -spent - start.price, seconds: facts.times.buy + at(expectedTotal(chain, (s) => end(s).seconds, "seconds")), sold: at(expectedTotal(chain, (s) => end(s).sold, "none")) };
}

/** The outlook of every item under one solved plan, by state. */
export function outlooksOf(graph: Graph, sol: RestartSolution, facts: ExitFacts): Outlook[] {
  const chain = planChain(graph, sol, graph.states.map((_, s) => s));
  const kind = (s: number): string => sol.exits[s]!.kind;
  // own use: giving up an item can mean selling it first
  const sells = (s: number): boolean => kind(s) === "sell" || ((kind(s) === "new-base" || kind(s) === "buy") && facts.sale[s]! > facts.timePrice * facts.times.sell);
  const sellTime = (s: number): number => (sells(s) ? facts.times.sell : 0);
  // the way out's value without what the plan charged or credited it for
  const paid = (s: number): number => sol.exits[s]!.value + sol.rate * sellTime(s) - (kind(s) === "new-base" ? sol.restart : 0);
  const chance = (of: string): Float64Array => expectedTotal(chain, (s) => (kind(s) === of ? 1 : 0), "none");
  const spent = expectedTotal(chain, (s) => -paid(s), "costs");
  const seconds = expectedTotal(chain, sellTime, "seconds");
  const [sold, again] = [chance("sell"), chance("new-base")];
  return graph.states.map((_, s) => ({ money: -spent[s]!, seconds: seconds[s]!, sold: sold[s]!, again: again[s]! }));
}

/** With fewer sales than this per base there is no item sold to speak of. */
export const RARELY = 1e-4;

/**
 * The best rate from one start and the plan that earns it (Dinkelbach's method). The surplus of the
 * start falls with the worth of time along straight lines, one per plan, so jumping to where the
 * current plan's line meets zero reaches the answer from below in a few solves. `known` are plans
 * already solved on this graph, the one with free time first; what any of them earns is a safe place
 * to begin. New ones are added to it. A start that loses money keeps the first, its smallest loss.
 */
export function solveForRate(graph: Graph, facts: ExitFacts, start: PricedStart, known: RestartSolution[]): RestartSolution {
  const [free] = known;
  if (!free || free.rate !== 0) throw new Error("craft engine: the first known plan must be the one with free time");
  if (free.value[start.state]! - start.price <= SETTLED) return free;
  let from = free;
  let next = -Infinity;
  for (const sol of known) {
    const earned = rateOf(earningsOf(graph, sol, facts, start));
    if (earned > next) [from, next] = [sol, earned];
  }
  for (let jump = 0; jump < MAX_JUMPS; jump++) {
    const sol = solveAtRate(graph, facts, next, from.policy);
    known.push(sol);
    from = sol;
    if (sol.value[start.state]! - start.price - next * facts.times.buy <= SETTLED) return sol;
    const better = rateOf(earningsOf(graph, sol, facts, start));
    if (better <= next * (1 + SETTLED)) return sol;
    next = better;
  }
  throw new Error("craft engine: the profit per hour does not settle");
}
