import { expectedUses, type Chain } from "./chain";
import { groupItems, type Groups } from "./documentGroups";
import type { ItemWriter } from "./documentItems";
import { prepOf, saleKey, type SaleInput } from "./documentSale";
import { walkStartOf } from "./plan";
import type { EngineState } from "./types";
import { endsWalk, groupVisits, type GroupVisits, type WalkStats } from "./walks";

/** Which of the situations a plan can meet get a step in the document, and what is left without one. */

/** Steps told in full: what a player reads. */
const FULL_STEPS = 200;
/** Situations that both fewer bases and fewer attempts than this come past are not told in full. */
const SELDOM = 0.001;
/**
 * The rest gets brief steps until an attempt meets an item without one less often than this. An attempt can
 * take dozens of bases, so what is rare for one base is not rare on the way to a finished item.
 */
const STRAY_ENOUGH = 0.04;
/** A result this likely has a step of its own, however seldom the step before it is met: whoever gets there needs it. */
const LIKELY = 0.05;
/** A bound on the file. */
const BRIEF_STEPS = 1_500;

/** How much of a plan is written down; other limits than these are for tests, which need gaps they can count. */
export interface LayoutLimits {
  full: number;
  brief: number;
}
const LIMITS: LayoutLimits = { full: FULL_STEPS, brief: BRIEF_STEPS };

export interface StepInput extends SaleInput {
  stats: WalkStats;
  chain: Chain;
  writer: ItemWriter;
  finished: (s: EngineState) => boolean;
  limits?: LayoutLimits;
}

/** One step of the document: a group of items, and the one of them that is shown. */
export interface Situation {
  group: number;
  shown: number;
  id: string;
  /** Where sockets are filled at the end, that is a step of its own and this is the one after it. */
  saleId: string | null;
  /** Only what to do and where it leads. */
  brief: boolean;
}

/** Chances of coming to an item without a step. */
export interface Strays {
  perBase: number;
  /** Up to one sale or one finished item, every base on the way included. */
  perItem: number;
}

export interface Layout {
  groups: Groups;
  visits: GroupVisits;
  /** How often a base has the plan act on each state, worked out from the odds. */
  uses: Float64Array;
  steps: readonly Situation[];
  idOf: (state: number) => string | null;
}

/** Which groups one group's action leads to, all its items counted by how often they are met: how much flows there, and the likeliest item it finds there. */
export function flowOf({ chain }: Pick<StepInput, "chain">, { groups, groupOf }: Groups, uses: Float64Array, group: number): ReadonlyMap<number, { share: number; state: number }> {
  const to = new Map<number, { p: number; state: number; most: number }>();
  let all = 0;
  for (const s of groups[group]!.states) {
    const step = chain.steps[s];
    step?.to.forEach((t, k) => {
      const p = uses[s]! * step.p[k]!;
      const known = to.get(groupOf.get(t)!) ?? { p: 0, state: t, most: 0 };
      all += p;
      to.set(groupOf.get(t)!, { p: known.p + p, ...(p > known.most ? { state: t, most: p } : { state: known.state, most: known.most }) });
    });
  }
  return new Map(all === 0 ? [] : [...to].map(([g, x]) => [g, { share: x.p / all, state: x.state }] as const));
}

/** For choosing the steps: every item without one counts. `first`: how often each group is the first such one that a base comes to. */
export function straysOf({ chain, route }: Pick<StepInput, "chain" | "route">, groupOf: ReadonlyMap<number, number>, kept: ReadonlySet<number>): Strays & { first: ReadonlyMap<number, number> } {
  const has = (s: number): boolean => kept.has(groupOf.get(s)!);
  const steps = chain.steps.map((x, s) => (x && has(s) ? x : null));
  const uses = expectedUses({ ...chain, steps }, route.state);
  const { again: restarts, oneOff } = walkStartOf(route);
  const first = new Map<number, number>();
  let [perBase, again] = [0, 0];
  for (const s of chain.groups.order) {
    const n = uses[s]!;
    if (n === 0) continue;
    if (!has(s)) {
      perBase += n;
      first.set(groupOf.get(s)!, (first.get(groupOf.get(s)!) ?? 0) + n);
    } else if (!steps[s] && !oneOff && !endsWalk(route.solution.exits[s]!.kind, restarts)) again += n;
  }
  return { perBase, perItem: perBase === 0 ? 0 : perBase / (1 - again), first };
}

/** What a player meets who goes by the text alone, up to one sale or one finished item. */
export interface Followed extends Strays {
  /** How often a result has a step that the step before it does not list, because it is too rare there. */
  unlisted: number;
}

/**
 * `listed`: for each group with a step, the groups its lines name. A line that says to sell or drop the
 * item is enough without a step of its own; an item with neither line nor step is where the player is lost.
 */
export function followed({ chain, route }: Pick<StepInput, "chain" | "route">, groupOf: ReadonlyMap<number, number>, listed: ReadonlyMap<number, ReadonlySet<number>>): Followed {
  const uses = expectedUses({ ...chain, steps: chain.steps.map((x, s) => (x && listed.has(groupOf.get(s)!) ? x : null)) }, route.state);
  const { again: restarts, oneOff } = walkStartOf(route);
  const isNext = (s: number): boolean => !oneOff && !endsWalk(route.solution.exits[s]!.kind, restarts);
  let [lost, again, unlisted] = [0, 0, 0];
  for (const s of chain.groups.order) {
    const [n, names, step] = [uses[s]!, listed.get(groupOf.get(s)!), chain.steps[s]];
    if (n === 0 || !names) continue;
    if (!step) again += isNext(s) ? n : 0;
    step?.to.forEach((t, k) => {
      const [p, to] = [n * step.p[k]!, groupOf.get(t)!];
      if (t === s || (names.has(to) && listed.has(to))) return;
      if (listed.has(to)) unlisted += p;
      else if (!names.has(to)) lost += p;
      else if (isNext(t)) again += p;
    });
  }
  return { perBase: lost, perItem: lost === 0 ? 0 : lost / (1 - again), unlisted: unlisted / (1 - again) };
}

/** Adds the likeliest gaps until few enough are left. Half of what is missing at a time, because each new step opens the way to more. */
function briefGroups(i: StepInput, groups: Groups, uses: Float64Array, full: readonly number[], most: number): number[] {
  const { groupOf } = groups;
  const kept = new Set(full);
  const brief: number[] = [];
  const add = (group: number): void => {
    for (const open = [group]; open.length > 0; ) {
      const g = open.pop()!;
      if (!kept.has(g)) {
        if (brief.length >= most) return;
        kept.add(g);
        brief.push(g);
      }
      for (const [to, { share }] of flowOf(i, groups, uses, g)) if (share >= LIKELY && !kept.has(to)) open.push(to);
    }
  };
  full.forEach(add);
  for (;;) {
    const { first, perBase, perItem } = straysOf(i, groupOf, kept);
    if (perItem <= STRAY_ENOUGH || brief.length >= most) return brief;
    let left = perBase / 2;
    for (const [g, p] of [...first].sort((a, b) => b[1] - a[1])) {
      if (left <= 0 || brief.length >= most) break;
      add(g);
      left -= p;
    }
  }
}

/** The start comes first, then the full steps in the order the plan meets them, then the brief ones likewise. */
export function layoutOf(i: StepInput): Layout {
  const { route, stats, chain, limits = LIMITS } = i;
  const groups = groupItems(route, chain, (s) => saleKey(prepOf(i, s)));
  const { groupOf } = groups;
  const visits = groupVisits(chain, route.solution, walkStartOf(route), (s) => groupOf.get(s)!, stats);
  const uses = expectedUses(chain, route.state);
  const often = (g: number): number => Math.max(visits.perBase.get(g) ?? 0, visits.last.get(g) ?? 0);
  const first = groupOf.get(route.state)!;
  const most = (g: number): number => (g === first ? route.state : groups.groups[g]!.states.reduce((a, b) => (uses[b]! > uses[a]! ? b : a)));
  // the chain lists the items a plan ends in first
  const placeOf = new Map([...chain.groups.order].map((s, n) => [s, n] as const));
  const situation = (group: number): { group: number; shown: number; two: boolean } => {
    const shown = most(group);
    return { group, shown, two: prepOf(i, shown)?.sockets != null };
  };
  let room = limits.full;
  const full = [first, ...[...visits.perBase.keys()].filter((g) => g !== first && often(g) >= SELDOM).sort((a, b) => often(b) - often(a))].map(situation).filter((x) => (room -= x.two ? 2 : 1) >= 0);
  const brief = briefGroups(i, groups, uses, full.map((x) => x.group), limits.brief).map(situation);
  const inOrder = (list: readonly ReturnType<typeof situation>[]): ReturnType<typeof situation>[] => [...list].sort((a, b) => placeOf.get(b.shown)! - placeOf.get(a.shown)!);
  let n = 0;
  const numbered = (list: readonly ReturnType<typeof situation>[], isBrief: boolean): Situation[] => list.map(({ two, ...x }) => ({ ...x, id: `step-${++n}`, saleId: two ? `step-${++n}` : null, brief: isBrief }));
  const steps = [...numbered([full[0]!, ...inOrder(full.slice(1))], false), ...numbered(inOrder(brief), true)];
  const ids = new Map(steps.map((x) => [x.group, x.id]));
  return { groups, visits, uses, steps, idOf: (s) => ids.get(groupOf.get(s)!) ?? null };
}
