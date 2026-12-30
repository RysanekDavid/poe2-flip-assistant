import { componentsOf, settle } from "./components";
import type { Edge, Graph } from "./graph";

/**
 * Policy iteration (Howard). A state's value is what the item in hand is worth under best play: the
 * larger of its best way out (sell, stop, use, start over) and its best action's expected value minus
 * cost and time. It begins with "take every way out" or with an earlier plan of the same graph, works
 * out what that plan is worth, and switches to better actions until none is left. Every value on the
 * way is one real plan's, so nothing here can invent profit.
 */

export interface Exit {
  value: number;
  kind: "sell" | "stop" | "use" | "new-base" | "buy" | "known";
}

export interface Solution {
  value: Float64Array;
  /** Index into graph.edges[state]; -1 = take the way out. */
  policy: Int32Array;
  exits: readonly Exit[];
  /** What a second of handling was charged at (see effort.ts); 0 for own use. */
  rate: number;
  /** Plans looked at on the way. */
  rounds: number;
}

/** In Divine Orbs: far below the cheapest orb, so it never decides between two actions. */
const TOLERANCE = 1e-8;
/**
 * Good enough to tell which actions to switch to; the last round is worked out in full. It must stay
 * well under WORTH_ACTING: a switch that only looks better can close a loop nothing ever leaves.
 */
const ROUGH = 1e-6;
const MAX_ROUNDS = 1_000;
/** An action must beat the plan so far by more than the solver's own error, or the item is left alone. */
const WORTH_ACTING = 1e-5;

const bitCache = new Map<number, readonly number[]>();
export function bitsOf(mask: number): readonly number[] {
  const hit = bitCache.get(mask);
  if (hit) return hit;
  const out: number[] = [];
  for (let m = mask, i = 0; m > 0; m >>= 1, i++) if (m & 1) out.push(i);
  bitCache.set(mask, out);
  return out;
}

const bestOf = (e: Edge, mask: number, value: Float64Array): number => {
  let top = -Infinity;
  for (const i of bitsOf(mask)) top = Math.max(top, value[e.next[i]!]!);
  return top;
};

/** What a fresh set is worth when it has to be taken as it comes: the reroll's payoff. */
function secondSet(e: Edge, value: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < e.p.length; i++) sum += e.p[i]! * bestOf(e, e.masks![i]!, value);
  return sum;
}

/** Paying for a fresh set after seeing the first: the omen and the time of another reveal. */
export const rerollValue = (e: Edge, value: Float64Array, rate: number): number => (e.reroll == null ? -Infinity : secondSet(e, value) - e.reroll - rate * e.seconds);

/** The order in which options are taken, and what a player is told to do with them. */
export interface OptionOrder {
  /** Positions in `Edge.next`, the one to take first in front. */
  order: readonly number[];
  /** So many of them are worth more than paying for a fresh set. */
  kept: number;
  /** Place in `order` by position. */
  placeOf: ReadonlyMap<number, number>;
}

/**
 * The one order everybody goes by: the plan's odds, the list a player reads and the simulator. By worth;
 * options worth the same stay in the order of the pool, wanted mods first (see `Pool.offer`). Without a
 * stated order for equals the odds would follow one of them and the player another.
 */
export function optionOrder(e: Edge, value: Float64Array, rate: number): OptionOrder {
  const worth = (i: number): number => value[e.next[i]!]!;
  const again = rerollValue(e, value, rate);
  const best = [...bitsOf(e.masks!.reduce((all, mask) => all | mask, 0))].sort((a, b) => worth(b) - worth(a));
  const alike: number[][] = [];
  for (const i of best) {
    const last = alike[alike.length - 1];
    if (last && worth(last[0]!) - worth(i) <= WORTH_ACTING && worth(last[0]!) >= again === worth(i) >= again) last.push(i);
    else alike.push([i]);
  }
  const order = alike.flatMap((list) => list.sort((a, b) => a - b));
  return { order, kept: order.filter((i) => worth(i) >= again).length, placeOf: new Map(order.map((i, n) => [i, n] as const)) };
}

function offerValue(e: Edge, value: Float64Array, rate: number): number {
  const again = rerollValue(e, value, rate);
  let sum = 0;
  for (let i = 0; i < e.p.length; i++) sum += e.p[i]! * Math.max(again, bestOf(e, e.masks![i]!, value));
  return sum - e.cost;
}

export function actionValue(e: Edge, value: Float64Array, from: number, rate: number): number {
  if (e.masks) return offerValue(e, value, rate) - rate * e.seconds;
  let stay = 0;
  let sum = 0;
  const { next, p } = e;
  for (let i = 0; i < next.length; i++) {
    const to = next[i]!;
    if (to === from) stay += p[i]!;
    else sum += p[i]! * value[to]!;
  }
  // repeating until the item changes: the price is paid 1/(1-stay) times
  return stay >= 1 ? -Infinity : (sum - e.cost - rate * e.seconds) / (1 - stay);
}

export interface SolveOptions {
  rate?: number;
  /** The policy of an earlier solution of the same graph: a near answer saves most of the work. */
  warm?: Int32Array | undefined;
}

/** What following `policy` is worth in every state. */
function worthOf(graph: Graph, exits: readonly Exit[], policy: Int32Array, rate: number, value: Float64Array, tolerance: number): void {
  const edgeOf = (s: number): Edge | null => (policy[s]! < 0 ? null : graph.edges[s]![policy[s]!]!);
  settle(componentsOf(graph.states.length, (s) => edgeOf(s)?.next ?? []), value, (s) => {
    const e = edgeOf(s);
    return e ? actionValue(e, value, s, rate) : exits[s]!.value;
  }, tolerance);
}

/** Switches to a better action or back to the way out wherever that gains something. */
function improve(graph: Graph, exits: readonly Exit[], policy: Int32Array, rate: number, value: Float64Array): boolean {
  let changed = false;
  for (let s = 0; s < policy.length; s++) {
    let best = value[s]! + WORTH_ACTING;
    let to = policy[s]!;
    if (exits[s]!.value > best) [best, to] = [exits[s]!.value, -1];
    const edges = graph.edges[s]!;
    for (let a = 0; a < edges.length; a++) {
      const v = actionValue(edges[a]!, value, s, rate);
      if (v > best) [best, to] = [v, a];
    }
    if (to !== policy[s]) {
      policy[s] = to;
      changed = true;
    }
  }
  return changed;
}

export function solve(graph: Graph, exits: readonly Exit[], { rate = 0, warm }: SolveOptions = {}): Solution {
  const n = graph.states.length;
  const policy = warm ? warm.slice() : new Int32Array(n).fill(-1);
  const value = Float64Array.from(exits, (x) => x.value);
  let tolerance = ROUGH;
  for (let rounds = 1; rounds <= MAX_ROUNDS; rounds++) {
    worthOf(graph, exits, policy, rate, value, tolerance);
    if (improve(graph, exits, policy, rate, value)) continue;
    if (tolerance === TOLERANCE) return { value, policy, exits, rate, rounds };
    tolerance = TOLERANCE;
  }
  throw new Error(`craft engine: no best plan after ${MAX_ROUNDS} rounds`);
}
