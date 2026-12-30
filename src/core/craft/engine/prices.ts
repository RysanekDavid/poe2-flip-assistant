import type { AssumedPrice, PriceQuote } from "../pricing/contract";
import { allSlots, slotInfo } from "./state";
import type { ResultSpec, TargetSpec } from "./target";
import type { EngineState, MaterialUse } from "./types";

/**
 * Prices are injected, in Divine Orbs. A quote is a measured price from the price service, an
 * assumption somebody typed in (always shown as one), or unknown with a reason. Unknown is a value
 * of its own: it never turns into 0 on the way to a verdict.
 */

export type EngineQuote = PriceQuote | AssumedPrice;

export function assumedPrice(value: number, reason: string, band: { low?: number; high?: number } = {}): AssumedPrice {
  const { low = value, high = value } = band;
  if (!(Number.isFinite(value) && 0 <= low && low <= value && value <= high)) throw new Error(`assumed price ${value} (${low}-${high}) is not a price`);
  return { status: "assumed", value, low, high, reason };
}

export type QuoteEnd = "value" | "low" | "high";
/** The number behind a quote, or null when there is none. */
export const amountOf = (q: EngineQuote, end: QuoteEnd = "value"): number | null => (q.status === "unknown" ? null : q[end]);

export interface MaterialPrices {
  quote: (id: string) => EngineQuote;
}

export interface MaterialCost {
  /** Sum of the known prices. Not a cost to act on while `unknown` is not empty. */
  known: number;
  unknown: readonly string[];
}

export function costOf(prices: MaterialPrices, materials: readonly MaterialUse[]): MaterialCost {
  const unknown: string[] = [];
  let known = 0;
  for (const m of materials) {
    const amount = amountOf(prices.quote(m.id));
    if (amount == null) unknown.push(m.id);
    else known += amount * m.qty;
  }
  return { known, unknown };
}

/** Do distinct mods of the item meet every need? Small lists, so plain backtracking. */
function meets(classes: readonly string[], needs: ResultSpec["needs"]): boolean {
  const wanted = needs.flatMap((n) => Array.from({ length: n.count }, () => n.anyOf));
  const place = (i: number, used: ReadonlySet<number>): boolean => {
    if (i === wanted.length) return true;
    return classes.some((c, j) => !used.has(j) && wanted[i]!.includes(c) && place(i + 1, new Set([...used, j])));
  };
  return place(0, new Set());
}

/** The results this item meets, best grade first. Hidden mods count for nothing. */
export function resultsOf(spec: TargetSpec, s: EngineState): ResultSpec[] {
  const classes = allSlots(s).flatMap((t) => {
    const i = slotInfo(t);
    return i.kind === "mod" ? [i.classId] : [];
  });
  return spec.results.filter((r) => r.rarity === s.rarity && meets(classes, r.needs)).sort((a, b) => b.grade - a.grade);
}

/** One orb used on an item before its sale to roll its numbers again, as long as they are too low. */
export interface RollRule {
  /** The mods that tell this item from others of the same kind, as the game words them; empty when there is nothing to tell apart. */
  when: readonly string[];
  /** Physical DPS under which another orb pays. */
  below: number;
  /** How often such an item has these mods. */
  chance: number;
  /** Orbs this takes on average. */
  used: number;
}

/** What is done to an item right before it is sold. */
export interface SalePrep {
  /** `qty` is an average here. */
  materials: readonly MaterialUse[];
  /** What they cost together on average. */
  cost: number;
  /** Put into the free sockets of one item; part of `materials`. */
  sockets: { materials: readonly MaterialUse[]; cost: number } | null;
  /** Where no rule fits, the item is sold with the numbers it has. */
  rolls: readonly RollRule[];
}

/** What fills one free socket of a finished item. */
export interface SocketFill {
  materials: readonly MaterialUse[];
  cost: number;
}

/** All free sockets of one item filled; null where it has none. */
export const fillSockets = ({ materials, cost }: SocketFill, sockets: number): SalePrep["sockets"] =>
  sockets === 0 ? null : { materials: materials.map((m) => ({ ...m, qty: m.qty * sockets })), cost: cost * sockets };

/** One sale: what the buyer pays, and what went into the item right before. */
export interface Sold {
  paid: number;
  spent: number;
}

export interface ItemValue {
  /** What it brings when sold now, after costs of selling; null when nobody knows. */
  value: number | null;
  /** The mean asking price behind `value`, before the sale share and what is spent on selling; left out where it can't be told. */
  ask?: number;
  /** Why the value is unknown or may be higher than stated. */
  unknown: readonly string[];
  /** Chance that nobody knows what the item brings; `value` then counts that part as 0. */
  unknownShare?: number;
  /** The most an item of partly unknown value can bring, where the prices say so. */
  atMost?: number;
  /** One sale at the rolls the item turned out to have; left out where every sale brings `value`. Their mean `paid` less `spent` is `value`. */
  draw?: (random: () => number) => Sold;
  /** What `value` counts on being done first; left out where nothing is. */
  prep?: () => SalePrep;
}

/** What an item sells for as it is. The engine asks this of every state. */
export type Valuer = (s: EngineState) => ItemValue;

/** Values an item by the best named result it meets: for targets without a damage number. */
export function resultValuer(spec: TargetSpec, quoteOf: (resultId: string) => EngineQuote): Valuer {
  return (s) => {
    let value: number | null = null;
    const unknown: string[] = [];
    for (const r of resultsOf(spec, s)) {
      const amount = amountOf(quoteOf(r.id));
      if (amount == null) unknown.push(r.id);
      else value = Math.max(value ?? 0, amount);
    }
    return { value, unknown };
  };
}
