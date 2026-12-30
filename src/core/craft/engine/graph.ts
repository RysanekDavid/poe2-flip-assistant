import { legalActions, type ActionCtx } from "./actions";
import { secondsOf, type HandlingTimes } from "./handling";
import { costOf, type MaterialCost, type MaterialPrices } from "./prices";
import { allSlots, slotInfo, stateId } from "./state";
import type { EngineAction, EngineState, MaterialUse } from "./types";

/** Every item reachable from the starts, with its legal actions, in flat arrays the solver can sweep. */

export class StateCapError extends Error {
  override name = "StateCapError";
}

export interface GraphOptions {
  stateCap: number;
  /**
   * Materials without a price: "exclude" leaves the action out (what a plan may rest on);
   * "free" prices it at next to nothing, only ever used to ask whether an unknown price COULD change the answer.
   */
  unpriced: "exclude" | "free";
  /** False for an item whose value is already known from another solve: it gets no actions. */
  expand?: (s: EngineState) => boolean;
  times: HandlingTimes;
  /** The same search at another item level: where an action leads to the same items, its list is used again. */
  like?: Graph;
}

export const DEFAULT_STATE_CAP = 150_000;

/**
 * What a material costs at least. With costless steps a plan that goes in circles for ever would look as
 * good as the sale it never makes. Far below any real price, and above what the solver acts on.
 */
export const NEXT_TO_NOTHING = 1e-4;

/** An action without its outcomes; the edge holds those as numbers. One object per action id. */
export interface ActionInfo extends Omit<EngineAction, "result"> {
  /** Reveals: what a fresh set of options uses up, where the game sells one. */
  reroll?: readonly MaterialUse[];
}

export interface Edge {
  action: ActionInfo;
  cost: number;
  /** Handling time of one use. */
  seconds: number;
  /** Rolled: outcome states with chances. */
  next: readonly number[];
  p: readonly number[];
  /** Offered: `next` are the options, `masks`/`p` the sets; `reroll` is the price of one fresh set. */
  masks: readonly number[] | null;
  reroll: number | null;
}

export interface Graph {
  states: readonly EngineState[];
  /** Position of an item by stateId(); items nothing more is done to can share one. */
  index: ReadonlyMap<number, number>;
  edges: ReadonlyArray<readonly Edge[]>;
  /** Materials that kept a legal action out because nobody priced them. */
  unpriced: readonly string[];
  /** The same as the game calls them. */
  unpricedNames: readonly string[];
}

/**
 * Search limit: a rare that lost every key mod is sold or dropped, not crafted on. It leaves value
 * out, never adds any, and is printed with the plan. A junk fractured mod is no reason to stop: it
 * costs one slot, and many dear listed bows carry one.
 */
export function worthCrafting(ctx: ActionCtx, s: EngineState): boolean {
  if (s.rarity !== "R") return true;
  return allSlots(s).some((t) => {
    const i = slotInfo(t);
    return i.kind === "mod" && ctx.target.classes.get(i.classId)!.role === "key";
  });
}

/**
 * Nothing more happens to an item that is not worth crafting, so all of them with the same mods that
 * can matter to a buyer are one state: the first one met stands for the rest.
 */
function finalKey(ctx: ActionCtx, s: EngineState): string | null {
  if (worthCrafting(ctx, s)) return null;
  return allSlots(s).filter((t) => {
    const i = slotInfo(t);
    return i.kind === "mod" && !ctx.target.inert.has(i.classId);
  }).join(",");
}

/** Of a large goal's hundred million chances nine in ten stand in a list that some other action has too, so each list is kept once. */
export function chanceLists(): (p: readonly number[]) => readonly number[] {
  const known = new Map<number, Array<readonly number[]>>();
  return (p) => {
    let hash = p.length;
    for (const x of p) hash = Math.imul(hash ^ Math.floor(x * 0x7fffffff), 16777619);
    const alike = known.get(hash) ?? [];
    const same = alike.find((q) => q.length === p.length && q.every((x, i) => x === p[i]));
    if (same) return same;
    known.set(hash, [...alike, p]);
    return p;
  };
}

/** Currencies that differ in odds only, and other item levels, lead to the same items. */
function knownList(next: readonly number[], others: ReadonlyArray<readonly Edge[]>): readonly number[] {
  for (const edges of others) for (const e of edges) if (e.next.length === next.length && e.next.every((n, i) => n === next[i])) return e.next;
  return next;
}

interface Builder {
  /** The one copy of a list of chances. */
  shared: (p: readonly number[]) => readonly number[];
  times: HandlingTimes;
  states: EngineState[];
  index: Map<number, number>;
  finals: Map<string, number>;
  actions: Map<string, ActionInfo>;
  /** Costs by action id: an id always means the same materials. */
  costs: Map<string, MaterialCost>;
  like: Graph | undefined;
  ctx: ActionCtx;
  cap: number;
}

function indexOf(b: Builder, s: EngineState): number {
  const known = b.index.get(stateId(s));
  if (known !== undefined) return known;
  const final = finalKey(b.ctx, s);
  const at = (final == null ? undefined : b.finals.get(final)) ?? b.states.length;
  if (at === b.states.length) {
    if (at >= b.cap) throw new StateCapError(`craft engine: more than ${b.cap} reachable states. Narrow the target's classes or raise the cap; a cut-off plan would be wrong without saying so`);
    const twin = b.like?.states[at];
    b.states.push(twin && stateId(twin) === stateId(s) ? twin : s);
    if (final != null) b.finals.set(final, at);
  }
  b.index.set(stateId(s), at);
  return at;
}

function infoOf(b: Builder, { id, kind, label, materials, result }: EngineAction): ActionInfo {
  const seen = b.actions.get(id);
  if (seen) return seen;
  const info = { id, kind, label, materials, ...(result.kind === "offered" && result.reroll ? { reroll: result.reroll } : {}) };
  b.actions.set(id, info);
  return info;
}

function toEdge(b: Builder, prices: MaterialPrices, a: EngineAction, cost: number, free: boolean): Edge {
  const r = a.result;
  const action = infoOf(b, a);
  const seconds = secondsOf(a.kind, b.times);
  if (r.kind === "rolled") {
    return { action, cost, seconds, next: r.outcomes.map((o) => indexOf(b, o.state)), p: b.shared(r.outcomes.map((o) => o.p)), masks: null, reroll: null };
  }
  const again = r.reroll ? costOf(prices, r.reroll) : null;
  const canReroll = again != null && (free || again.unknown.length === 0);
  return {
    action,
    cost,
    seconds,
    next: r.options.map((s) => indexOf(b, s)),
    p: b.shared(r.sets.map((x) => x.p)),
    masks: b.shared(r.sets.map((x) => x.mask)),
    reroll: canReroll ? Math.max(again.known, NEXT_TO_NOTHING) : null,
  };
}

const sameResult = (a: Edge, b: Edge): boolean => a.masks == null && b.masks == null && a.next.length === b.next.length && a.next.every((n, i) => n === b.next[i] && Math.abs(a.p[i]! - b.p[i]!) < 1e-12);

/** Same outcomes for more money is never better: keep the cheapest of each distribution. */
function cheapestPerResult(edges: readonly Edge[]): Edge[] {
  const kept: Edge[] = [];
  for (const e of edges) {
    const at = kept.findIndex((k) => sameResult(k, e));
    if (at < 0) kept.push(e);
    else if (e.cost < kept[at]!.cost) kept[at] = e;
  }
  return kept;
}

/** An action that always gives back the same item can only cost money. */
const goesNowhere = (e: Edge, from: number): boolean => e.masks == null && e.next.length === 1 && e.next[0] === from;

export function buildGraph(ctx: ActionCtx, prices: MaterialPrices, starts: readonly EngineState[], options: GraphOptions): Graph {
  const b: Builder = { shared: chanceLists(), times: options.times, states: [], index: new Map(), finals: new Map(), actions: new Map(), costs: new Map(), like: options.like, ctx, cap: options.stateCap };
  const unpriced = new Map<string, string>();
  const leftOut = (materials: readonly MaterialUse[], ids: readonly string[]): void => materials.filter((m) => ids.includes(m.id)).forEach((m) => unpriced.set(m.id, m.label));
  const edges: Edge[][] = [];
  // a start is placed first, so starts keep the order they were given in when they are distinct
  for (const s of starts) indexOf(b, s);
  for (let i = 0; i < b.states.length; i++) {
    const s = b.states[i]!;
    const own: Edge[] = [];
    const open = worthCrafting(ctx, s) && (options.expand?.(s) ?? true);
    for (const a of open ? legalActions(ctx, s) : []) {
      const cost = b.costs.get(a.id) ?? costOf(prices, a.materials);
      b.costs.set(a.id, cost);
      leftOut(a.materials, cost.unknown);
      if (a.result.kind === "offered" && a.result.reroll) leftOut(a.result.reroll, costOf(prices, a.result.reroll).unknown);
      if (cost.unknown.length > 0 && options.unpriced === "exclude") continue;
      const paid = a.materials.length > 0 ? Math.max(cost.known, NEXT_TO_NOTHING) : 0;
      const e = toEdge(b, prices, a, paid, options.unpriced === "free");
      if (!goesNowhere(e, i)) own.push({ ...e, next: knownList(e.next, [own, options.like?.edges[i] ?? []]) });
    }
    edges.push(cheapestPerResult(own));
  }
  // only the building looks things up here, and a large goal leaves a gigabyte behind
  ctx.adds.clear();
  return { states: b.states, index: b.index, edges, unpriced: [...unpriced.keys()].sort(), unpricedNames: [...unpriced.values()].sort() };
}
