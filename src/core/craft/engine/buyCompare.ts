import { priceAtStep, type PriceStep, type StepQuote } from "../pricing/steps";
import type { CompiledTarget } from "./compile";
import { resultsOf } from "./prices";
import type { Need, TargetSpec } from "./target";
import type { EngineState } from "./types";

/**
 * Is it cheaper to buy a weapon like the finished one? Searches ask for "at least this much physical
 * DPS", some of them for one more mod, so a finished weapon has a comparable ask only where such a
 * search covers its damage and every mod it must have. Everything else is told for what it is: a
 * floor without the missing mod, or a stronger weapon.
 */

/** One measured search among finished weapons. */
export interface FinishedSearch {
  id: string;
  label: string;
  /** Lowest physical DPS it asked for. */
  at: number;
  /** Mod it asked for besides, by the id `covers` uses; null for damage alone. */
  side: string | null;
  quote: StepQuote;
}

export interface FinishedMarket {
  league: string;
  searches: readonly FinishedSearch[];
  /** What a search has to ask for so that this modifier is paid for: its damage, a side mod by id, or nothing anybody searched. */
  covers: (modId: string) => "damage" | { side: string } | null;
  /** Mods that add damage of another kind, which no physical DPS shows. */
  addsOther?: (modId: string) => boolean;
  /** Physical DPS of a finished item over the rolls it can have, runes in. */
  dpsOf: (t: CompiledTarget) => (s: EngineState) => readonly Roll[];
}

interface Roll {
  p: number;
  pdps: number;
}

/** The average one, as the cost it stands beside is an average too, and the range eight in ten fall into. */
export interface DpsRange {
  typical: number;
  low: number;
  high: number;
}

/** What one finished item takes on average: money, everything that goes into it included, and handling time. */
export interface Effort {
  money: number;
  seconds: number;
}

/** What a second of the player's time is worth to him, and how many of them buying one item takes. */
export interface TimeWorth {
  rate: number;
  buying: number;
}

export interface CraftCost {
  /** Money alone. */
  cost: number;
  seconds: number;
  /** Money and time together, which is what the way to craft it was chosen by. */
  withTime: number;
  /** The ask at which buying one comes to the same, the time it takes to buy counted too. */
  worthPaying: number;
}

export function craftCost({ money, seconds }: Effort, { rate, buying }: TimeWorth): CraftCost {
  const withTime = money + rate * seconds;
  return { cost: money, seconds, withTime, worthPaying: withTime - rate * buying };
}

/** The cheapest way to an item that just meets the goal, where the plan pays for a better one. */
export interface PlainGoal extends CraftCost {
  dps: DpsRange;
}

/** What the turning point of a plan nobody could hold against a price is a price of. */
export const FINISHED_ONE = "a finished one that meets the goal";

export interface MeasuredAsk {
  value: number;
  low: number;
  high: number;
  /** The searches it was read from: one, or the two it lies between. */
  from: readonly FinishedSearch[];
}

export interface BuyComparison extends CraftCost {
  time: TimeWorth;
  decision: "buy" | "craft" | "not-measured";
  /** Physical DPS of the finished item. */
  dps: DpsRange;
  /** Wished mods with damage of another kind, which `dps` leaves out. */
  notInDps: readonly string[];
  /** Null where the plan itself is the plain one. */
  plain: PlainGoal | null;
  /** What sellers ask for the same DPS and mods; null where nobody measured that. */
  same: MeasuredAsk | null;
  /** The same DPS without the mods in `missing`: such an item costs at least this. Only where `same` is null. */
  floor: MeasuredAsk | null;
  missing: readonly string[];
  /**
   * The cheapest measured one with every wanted mod and at least the damage a finished one has on average,
   * so whoever buys it for less than the craft costs gets more for less. `beats`: share of finished ones it is as strong as.
   * `unasked`: wished mods the search did not name, only the damage they add.
   */
  stronger: { search: FinishedSearch; value: number; low: number; high: number; beats: number; unasked: readonly string[] } | null;
}

export interface FinishedEnd {
  state: EngineState;
  share: number;
}

function quantile(rolls: readonly Roll[], part: number): number {
  const sorted = [...rolls].sort((a, b) => a.pdps - b.pdps);
  let left = part * sorted.reduce((n, r) => n + r.p, 0);
  for (const r of sorted) {
    left -= r.p;
    if (left <= 0) return r.pdps;
  }
  return sorted[sorted.length - 1]!.pdps;
}

const shareOf = (ends: readonly FinishedEnd[]): number => ends.reduce((n, e) => n + e.share, 0);

const rollsOf = (m: FinishedMarket, t: CompiledTarget, ends: readonly FinishedEnd[]): Roll[] => {
  const all = shareOf(ends);
  return ends.flatMap((e) => m.dpsOf(t)(e.state).map((r) => ({ p: (r.p * e.share) / all, pdps: r.pdps })));
};

const averageOf = (rolls: readonly Roll[]): number => rolls.reduce((n, r) => n + r.p * r.pdps, 0) / rolls.reduce((n, r) => n + r.p, 0);
const rangeOf = (rolls: readonly Roll[]): DpsRange => ({ typical: averageOf(rolls), low: quantile(rolls, 0.1), high: quantile(rolls, 0.9) });

/** The same figures for another plan's finished items; null when it finishes none. */
export const plainGoal = (m: FinishedMarket, t: CompiledTarget, ends: readonly FinishedEnd[], cost: CraftCost): PlainGoal | null =>
  shareOf(ends) === 0 ? null : { ...cost, dps: rangeOf(rollsOf(m, t, ends)) };

interface Asked {
  /** Side mods every finished item has, each with the wish it fulfils. */
  sides: ReadonlyMap<string, string>;
  /** Wanted mods no search asked for, in words. */
  uncounted: readonly string[];
  /** Wanted mods a search pays for by their damage only: it can find an item without them. */
  asDamage: readonly string[];
  /** Wanted mods with damage of another kind. */
  other: readonly string[];
}

const labelOf = (spec: TargetSpec, need: Need): string => [...new Set(need.anyOf.map((id) => spec.classes.find((c) => c.id === id)!).map((c) => c.wish ?? c.label))].join(" or ");

/** What a search would have to ask for to find an item like the finished ones. */
function askedOf(m: FinishedMarket, t: CompiledTarget, ends: readonly FinishedEnd[]): Asked {
  const needs = new Set(ends.flatMap(({ state }) => resultsOf(t.spec, state).find((r) => r.full || r.acceptable)?.needs ?? []));
  const [sides, uncounted, asDamage, other] = [new Map<string, string>(), new Set<string>(), new Set<string>(), new Set<string>()];
  const mods = [...t.families.flatMap((f) => f.tiers), ...t.writes];
  for (const need of needs) {
    const mine = mods.filter((x) => need.anyOf.includes(x.classId));
    const found = mine.map((x) => m.covers(x.modId));
    if (mine.some((x) => m.addsOther?.(x.modId))) other.add(labelOf(t.spec, need));
    if (found.every((c) => c === "damage")) {
      asDamage.add(labelOf(t.spec, need));
      continue;
    }
    const [first] = found;
    // a search names one more mod at most, so a wish for several of a kind is not covered either
    if (need.count === 1 && first && first !== "damage" && found.every((c) => c && c !== "damage" && c.side === first.side)) sides.set(first.side, labelOf(t.spec, need));
    else uncounted.add(labelOf(t.spec, need));
  }
  return { sides, uncounted: [...uncounted], asDamage: [...asDamage], other: [...other] };
}

/** What searches for the same side mod say at this DPS. `atLeast`: it lies above the best of them. Null below the first. */
function askAt(m: FinishedMarket, side: string | null, pdps: number): { ask: MeasuredAsk; atLeast: boolean } | null {
  const searches = m.searches.filter((s) => s.side === side && s.quote.status !== "unknown").sort((a, b) => a.at - b.at);
  const under = searches.filter((s) => s.at <= pdps).pop();
  if (!under) return null;
  const over = searches.find((s) => s.at > pdps);
  const found = priceAtStep(m.league, searches.map(({ at, quote }): PriceStep => ({ at, quote })), pdps);
  if (found.status === "unknown") return null;
  return { ask: { value: found.value, low: found.low, high: found.high, from: under.at === pdps || !over ? [under] : [under, over] }, atLeast: !over && under.at < pdps };
}

function strongerOf(m: FinishedMarket, { sides, uncounted, asDamage }: Asked, rolls: readonly Roll[]): BuyComparison["stronger"] {
  if (uncounted.length > 0 || sides.size > 1) return null;
  const [side = null] = sides.keys();
  const all = rolls.reduce((n, r) => n + r.p, 0);
  const usual = Math.max(quantile(rolls, 0.5), averageOf(rolls));
  const beats = (at: number): number => rolls.reduce((n, r) => n + (r.pdps <= at ? r.p : 0), 0) / all;
  const enough = m.searches.flatMap((search) => {
    const { quote } = search;
    return quote.status === "unknown" || search.at < usual || (side != null && search.side !== side) ? [] : [{ search, value: quote.value, low: quote.low, high: quote.high, beats: beats(search.at), unasked: asDamage }];
  });
  return enough.sort((a, b) => a.value - b.value)[0] ?? null;
}

/** Decided on money and time together, on both sides. Null when the plan finishes none. */
export function compareWithBuying(m: FinishedMarket, t: CompiledTarget, ends: readonly FinishedEnd[], effort: Effort, time: TimeWorth, plain: PlainGoal | null = null): BuyComparison | null {
  if (shareOf(ends) === 0) return null;
  const rolls = rollsOf(m, t, ends);
  const dps = rangeOf(rolls);
  const asked = askedOf(m, t, ends);
  const covered = asked.uncounted.length === 0 && asked.sides.size <= 1;
  const [wanted = null] = asked.sides.keys();
  const like = covered ? askAt(m, wanted, dps.typical) : null;
  const same = like && !like.atLeast ? like.ask : null;
  // an item with one mod less, or a little weaker, never costs more: the dearest such search is a floor
  const [floor = null] = same ? [] : [null, ...asked.sides.keys()].flatMap((side) => {
    const found = askAt(m, side, dps.typical);
    return found ? [{ side, ask: found.ask }] : [];
  }).sort((a, b) => b.ask.value - a.ask.value);
  const stronger = strongerOf(m, asked, rolls);
  const cost = craftCost(effort, time);
  const buy = [same, stronger].some((ask) => ask != null && ask.value <= cost.worthPaying);
  const least = same?.value ?? floor?.ask.value;
  return {
    decision: buy ? "buy" : least != null && cost.worthPaying < least ? "craft" : "not-measured",
    ...cost, time, dps, plain, same, notInDps: asked.other, floor: floor?.ask ?? null, stronger,
    missing: same ? [] : [...[...asked.sides].filter(([side]) => side !== floor?.side).map(([, label]) => label), ...asked.uncounted],
  };
}
