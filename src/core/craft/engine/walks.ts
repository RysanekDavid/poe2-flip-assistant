import type { Chain, Step } from "./chain";
import type { Sold, Valuer } from "./prices";
import type { RestartSolution } from "./restart";
import type { EngineState } from "./types";

/** Seeded walks through a solved plan, for the numbers an average hides: the budget and the misses. */

/** mulberry32: small, fast, and the same numbers on every machine for a given seed. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Which of the step's outcomes comes up. */
function draw(step: Step, roll: number): number {
  let left = roll;
  for (let i = 0; i < step.p.length; i++) {
    left -= step.p[i]!;
    if (left < 0) return i;
  }
  return step.to.length - 1;
}

/** What this one use costs: a fresh set of options is paid for in full or not at all. */
const costOfUse = ({ cost, rerolls, again }: Step, outcome: number, random: () => number): number =>
  again ? cost - rerolls * again.cost + (random() < again.share[outcome]! ? again.cost : 0) : cost;

export interface WalkResult {
  /** Materials and every base bought on the way. What goes into the last item at the very end is not in it: see `Ends`. */
  spend: number;
  /** What the given-up items on the way sold for (own use). */
  income: number;
  bases: number;
  end: number;
  /** States of the last base, the one that led to the end. */
  path: ReadonlySet<number>;
}

const MAX_STEPS = 5_000_000;

export interface WalkStart {
  state: number;
  price: number;
  /** Sell: buy the next base when one ends worthless, so a walk is one item sold. */
  again: boolean;
  /** An item that can't be bought again: giving it up ends the walk, and the way out's value stands for the rest. */
  oneOff?: boolean;
}

/** Looks over a walk's shoulder. */
export interface Watcher {
  /** The states each base passed through, given-up ones included; `last` for the one the walk ends on. */
  base: (path: ReadonlySet<number>, last: boolean) => void;
}

/** Whether a way out ends a walk, or only the base, with the next one bought. */
export const endsWalk = (kind: RestartSolution["exits"][number]["kind"], again: boolean): boolean => kind !== "new-base" && !(kind === "stop" && again);

export function walkPlan(chain: Chain, sol: RestartSolution, start: WalkStart, random: () => number, watch?: Partial<Watcher>): WalkResult {
  let [spend, income, bases, s] = [start.price, 0, 1, start.state];
  let path = new Set<number>();
  for (let n = 0; n < MAX_STEPS; n++) {
    path.add(s);
    const step = chain.steps[s];
    if (step) {
      const outcome = draw(step, random());
      spend += costOfUse(step, outcome, random);
      s = step.to[outcome]!;
      continue;
    }
    const { kind, value } = sol.exits[s]!;
    const last = start.oneOff === true || endsWalk(kind, start.again);
    watch?.base?.(path, last);
    if (last) return { spend, income, bases, end: s, path };
    if (kind === "new-base") income += value - sol.restart;
    spend += start.price;
    bases++;
    path = new Set();
    s = start.state;
  }
  throw new Error("craft engine: a walk through the plan does not end");
}

export interface WalkStats {
  walks: number;
  /** Bases, materials, and the runes and orbs that go into the item before it is sold, or the runes in one that is kept. */
  meanSpend: number;
  /** Eight attempts in ten cost no more than this. */
  budget80: number;
  /** Money left at the end of a walk: eight in ten lie between the two. */
  net: { low: number; high: number };
  /** Share of attempts that end with less money than they began with. */
  lossShare: number;
  meanBases: number;
  /** Share of attempts that end on a full result. */
  fullHit: number;
  /** Median sale of the attempts that miss it; null when none missed. */
  typicalMiss: number | null;
  /** How attempts end, most common first. */
  ends: ReadonlyArray<{ state: number; share: number }>;
  /** Share of attempts whose last base passes through each state. */
  visits: ReadonlyMap<number, number>;
  /** Share of ALL bases started, given-up ones included, that pass through each state. */
  perBase: ReadonlyMap<number, number>;
  /** What the walks were drawn from: the same seed walks the same ways again. */
  seed: number;
}

/** What the walks need to know about the items a plan ends on. */
export interface Ends {
  isFull: (state: number) => boolean;
  /** One sale of the item. What it brings and what goes into it first hang on its rolls, so two of them can differ. */
  sell: (state: number, random: () => number) => Sold;
  /** What goes into an item the player keeps; nothing by default. */
  keep?: (state: number) => number;
}

/** Sells an item the way its value was worked out, at rolls drawn for each sale. */
export const sellerOf = (valueOf: Valuer, states: readonly EngineState[]): Ends["sell"] => (state, random) => {
  const v = valueOf(states[state]!);
  return v.draw ? v.draw(random) : { paid: v.value ?? 0, spent: 0 };
};

const at = (sorted: readonly number[], q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]!;

interface Played extends WalkResult {
  /** What the buyer paid for the last item; `spend` includes what went into it before the sale. */
  paid: number;
  /** The two set against each other. */
  sale: number;
}

/** Plays the plan, counts the bases that come past each state, and sells what each walk ends on. */
function play(chain: Chain, sol: RestartSolution, start: WalkStart, { sell, keep = () => 0 }: Ends, walks: number, seed: number): { results: Played[]; perBase: Map<number, number> } {
  // sales draw from numbers of their own, so what they need never changes the walks
  const [random, rolls] = [seededRandom(seed), seededRandom(seed + 0x5a1e)];
  const perBase = new Map<number, number>();
  let bases = 0;
  const watch: Watcher = {
    base: (path) => {
      bases++;
      for (const s of path) perBase.set(s, (perBase.get(s) ?? 0) + 1);
    },
  };
  const results = Array.from({ length: walks }, () => {
    const r = walkPlan(chain, sol, start, random, watch);
    const { paid, spent } = sell(r.end, rolls);
    const { kind } = sol.exits[r.end]!;
    return { ...r, paid, sale: paid - spent, spend: r.spend + (kind === "sell" ? spent : kind === "use" ? keep(r.end) : 0) };
  });
  for (const [s, n] of perBase) perBase.set(s, n / bases);
  return { results, perBase };
}

export function walkStats(chain: Chain, sol: RestartSolution, start: WalkStart, on: Ends, walks: number, seed: number): WalkStats {
  const { results, perBase } = play(chain, sol, start, on, walks, seed);
  const mean = (of: (r: Played) => number): number => results.reduce((n, r) => n + of(r), 0) / walks;
  const misses = results.filter((r) => !on.isFull(r.end)).map((r) => r.sale).sort((a, b) => a - b);
  const left = (r: Played): number => {
    const { kind, value } = sol.exits[r.end]!;
    return r.income - r.spend + (kind === "sell" ? r.paid : kind === "buy" || kind === "new-base" ? value : 0);
  };
  const nets = results.map(left).sort((a, b) => a - b);
  const ends = new Map<number, number>();
  const visits = new Map<number, number>();
  for (const r of results) for (const s of r.path) visits.set(s, (visits.get(s) ?? 0) + 1 / walks);
  for (const r of results) ends.set(r.end, (ends.get(r.end) ?? 0) + 1 / walks);
  return {
    walks,
    meanSpend: mean((r) => r.spend),
    budget80: at(results.map((r) => r.spend).sort((a, b) => a - b), 0.8),
    net: { low: at(nets, 0.1), high: at(nets, 0.9) },
    lossShare: nets.filter((x) => x < 0).length / walks,
    meanBases: mean((r) => r.bases),
    fullHit: 1 - misses.length / walks,
    typicalMiss: misses.length > 0 ? at(misses, 0.5) : null,
    ends: [...ends].map(([state, share]) => ({ state, share })).sort((a, b) => b.share - a.share),
    visits,
    perBase,
    seed,
  };
}

export interface GroupVisits {
  /** Share of walks whose last base passes through the group. */
  last: ReadonlyMap<number, number>;
  /** Share of all bases started that do. */
  perBase: ReadonlyMap<number, number>;
}

/** The walks of `stats` once more, counted by groups of states: a base that passes two of a group counts once. */
export function groupVisits(chain: Chain, sol: RestartSolution, start: WalkStart, groupOf: (state: number) => number, { walks, seed }: Pick<WalkStats, "walks" | "seed">): GroupVisits {
  const random = seededRandom(seed);
  const [lasts, all] = [new Map<number, number>(), new Map<number, number>()];
  let bases = 0;
  const base: Watcher["base"] = (path, last) => {
    bases++;
    for (const g of new Set([...path].map(groupOf))) {
      all.set(g, (all.get(g) ?? 0) + 1);
      if (last) lasts.set(g, (lasts.get(g) ?? 0) + 1);
    }
  };
  for (let n = 0; n < walks; n++) walkPlan(chain, sol, start, random, { base });
  const share = (counts: ReadonlyMap<number, number>, of: number): Map<number, number> => new Map([...counts].map(([g, n]) => [g, n / of]));
  return { last: share(lasts, walks), perBase: share(all, bases) };
}
