import { componentsOf, settle, type Components } from "./components";
import type { Edge, Graph } from "./graph";
import { bitsOf, optionOrder, type OptionOrder, type Solution } from "./solve";

/** The solved plan as a Markov chain: what happens and what it costs when the plan is followed. */

export interface Step {
  to: readonly number[];
  p: readonly number[];
  /** Expected material cost of one use, a reveal's reroll included. */
  cost: number;
  /** Expected handling time, likewise. */
  seconds: number;
  /** Reveals: chance that this use pays for a fresh set of options; 0 for everything else. */
  rerolls: number;
  /** Reveals that may pay for one: its price, and per outcome the chance that it was paid. For what single attempts cost. */
  again?: { cost: number; share: readonly number[] };
}

export interface Chain {
  /** Null where the plan takes the way out. */
  steps: ReadonlyArray<Step | null>;
  /** States the plan can visit from the starts it was built for, those it ends in first. */
  groups: Components;
}

/** Of the options on offer, the one that comes first. */
const pick = (mask: number, { placeOf }: OptionOrder): number => bitsOf(mask).reduce((a, b) => (placeOf.get(b)! < placeOf.get(a)! ? b : a));

export function stepOf(e: Edge, value: Float64Array, rate: number): Step {
  if (!e.masks) return { to: e.next, p: e.p, cost: e.cost, seconds: e.seconds, rerolls: 0 };
  const out = new Map<number, number>();
  const add = (option: number, p: number): void => void out.set(e.next[option]!, (out.get(e.next[option]!) ?? 0) + p);
  const offered = optionOrder(e, value, rate);
  let rerolls = 0;
  e.masks.forEach((mask, i) => {
    const option = pick(mask, offered);
    if (offered.placeOf.get(option)! < offered.kept) add(option, e.p[i]!);
    else rerolls += e.p[i]!;
  });
  const kept = new Map(out);
  if (rerolls > 0) e.masks.forEach((mask, i) => add(pick(mask, offered), rerolls * e.p[i]!));
  const paid = rerolls > 0 && e.reroll != null ? { again: { cost: e.reroll, share: [...out].map(([s, p]) => 1 - (kept.get(s) ?? 0) / p) } } : {};
  return { to: [...out.keys()], p: [...out.values()], cost: e.cost + rerolls * (e.reroll ?? 0), seconds: e.seconds * (1 + rerolls), rerolls, ...paid };
}

export function planChain(graph: Graph, sol: Solution, starts: readonly number[]): Chain {
  const steps: Array<Step | null> = new Array<Step | null>(graph.states.length).fill(null);
  const seen = new Uint8Array(graph.states.length);
  const childrenOf = (s: number): ArrayLike<number> => {
    if (!seen[s]) {
      seen[s] = 1;
      const a = sol.policy[s]!;
      if (a >= 0) steps[s] = stepOf(graph.edges[s]![a]!, sol.value, sol.rate);
    }
    return steps[s]?.to ?? [];
  };
  return { steps, groups: componentsOf(graph.states.length, childrenOf, starts) };
}

/** What each step of the plan adds to a total: its materials, its handling time, nothing, or what one use of it at a state counts for. */
export type Counted = "costs" | "seconds" | "none" | ((step: Step, state: number) => number);

const PRECISION = 1e-8;

/** Expected total of a payoff collected at the way out, plus what is counted on the way. */
export function expectedTotal(chain: Chain, atExit: (state: number) => number, count: Counted): Float64Array {
  const total = new Float64Array(chain.steps.length);
  settle(chain.groups, total, (s) => {
    const step = chain.steps[s];
    return step ? stepTotal(step, s, total, count) : atExit(s);
  }, PRECISION);
  return total;
}

/** Of all that ever reaches a loop this share may stay unfollowed: far less than any chance a document states. */
const UNFOLLOWED = 1e-9;
const MAX_ROUNDS = 100_000;

/** How often the plan acts on each state on average, begun once in `start`, uses that change nothing included. At a way out: the chance to end there. */
export function expectedUses({ steps, groups: { order, ends } }: Chain, start: number): Float64Array {
  const [uses, inflow] = [new Float64Array(steps.length), new Float64Array(steps.length)];
  inflow[start] = 1;
  // a group comes after every group it leads to, so from the back everything that flows into it is known
  for (let g = ends.length - 1; g >= 0; g--) {
    const group = order.subarray(g === 0 ? 0 : ends[g - 1]!, ends[g]!);
    const total = group.reduce((n, s) => n + inflow[s]!, 0);
    for (let round = 0, left = total; left > UNFOLLOWED * total; round++) {
      if (round > MAX_ROUNDS) throw new Error("craft engine: the uses in a loop do not settle");
      for (let k = group.length - 1; k >= 0; k--) passOn(steps[group[k]!]!, group[k]!, inflow, uses);
      left = group.length === 1 ? 0 : group.reduce((n, s) => n + inflow[s]!, 0);
    }
  }
  return uses;
}

function passOn(step: Step | null, s: number, inflow: Float64Array, uses: Float64Array): void {
  const come = inflow[s]!;
  if (come === 0) return;
  inflow[s] = 0;
  const stay = step ? step.to.reduce((n, to, k) => (to === s ? n + step.p[k]! : n), 0) : 0;
  const times = come / (1 - stay);
  uses[s] = uses[s]! + times;
  step?.to.forEach((to, k) => {
    if (to !== s) inflow[to] = inflow[to]! + times * step.p[k]!;
  });
}

function stepTotal(step: Step, s: number, total: Float64Array, count: Counted): number {
  let stay = 0;
  let sum = typeof count === "function" ? count(step, s) : count === "costs" ? step.cost : count === "seconds" ? step.seconds : 0;
  for (let i = 0; i < step.to.length; i++) {
    if (step.to[i] === s) stay += step.p[i]!;
    else sum += step.p[i]! * total[step.to[i]!]!;
  }
  return sum / (1 - stay);
}
