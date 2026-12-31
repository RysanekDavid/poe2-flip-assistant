import type { MarketPriceCategory, MarketPriceItem, MarketPricesResponse } from "./marketPricesContract";
import { trendLine } from "./trendLine";

/**
 * "What is the market doing": the three rates everyone trades in, what rises, what falls, what
 * trades most, and how each category moves. Pure and client-safe, computed from the same payload
 * the price table shows, so the overview and the table can never disagree.
 */

export const OVERVIEW_WINDOWS = ["24h", "7d"] as const;
export type OverviewWindow = (typeof OVERVIEW_WINDOWS)[number];

/** Worth of trades an hour, in Divine, from which one item's price is a market and not a few sales. */
export const LIQUID_DIV_PER_HOUR = 20;
/** The rise/fall lists ask for more, so a single buyer cannot put an item on top of them. */
export const MOVER_DIV_PER_HOUR = 100;
const LIST_LENGTH = 6;
/** A category's median needs a few items behind it to describe the category. */
const MIN_CATEGORY_ITEMS = 3;

const EXALTED = "exalted";
const CHAOS = "chaos";
/** The currencies prices are quoted in: they have their own tiles, not a place in the lists. */
const QUOTE_CURRENCIES: ReadonlySet<string> = new Set(["divine", EXALTED, CHAOS]);

type Changes = Pick<MarketPriceItem, "change24h" | "change7d">;

export const changeOf = (item: Changes, window: OverviewWindow): number | null => (window === "24h" ? item.change24h : item.change7d);

/** How much of an item changes hands in an hour, in Divine: units alone cannot compare a Mirror with a Chaos Orb. */
export function turnoverDivPerHour(item: Pick<MarketPriceItem, "valueDiv" | "volumePerHour">): number | null {
  return item.valueDiv === null || item.volumePerHour === null ? null : item.valueDiv * item.volumePerHour;
}

export interface RateTile {
  /** "1 <base> = value <quote>" */
  base: "divine" | "chaos";
  quote: "exalted" | "chaos";
  value: number;
  change24h: number | null;
  change7d: number | null;
  /** % since 7 days ago, oldest first; null when poe.ninja sent no trend for the pair. */
  line: number[] | null;
}

export interface CategoryMove {
  category: MarketPriceCategory;
  /** Median change of the category's liquid items; null when too few of them have one. */
  change: number | null;
  turnover: number;
  /** Part of the turnover is poe.ninja's volume, not trades counted on the exchange. */
  estimated: boolean;
}

export interface MarketOverview {
  tiles: RateTile[];
  risers: MarketPriceItem[];
  fallers: MarketPriceItem[];
  traded: MarketPriceItem[];
  categories: CategoryMove[];
}

/** % change of the ratio a/b, from each side's own % change against Divine. A null side is unknown. */
function ratioChange(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return null;
  const from = 1 + b / 100;
  return from > 0 ? ((1 + a / 100) / from - 1) * 100 : null;
}

function ratioLine(a: readonly number[] | null, b: readonly number[] | null): number[] | null {
  const length = a?.length ?? b?.length ?? 0;
  if (length < 2) return null;
  if (a !== null && b !== null && a.length !== b.length) return null;
  const points = Array.from({ length }, (_, i) => ratioChange(a === null ? 0 : (a[i] ?? null), b === null ? 0 : (b[i] ?? null)));
  return points.every((p): p is number => p !== null) ? points : null;
}

const lineOf = (item: MarketPriceItem): number[] | null => (item.spark7d === null ? null : trendLine(item.spark7d));

/**
 * Both orbs' changes are in Divine, so "1 Divine in Exalted" moves opposite to the Exalted Orb's
 * own number. A tile needs a rate; its trend needs the orb's row in the payload.
 */
function rateTiles(data: MarketPricesResponse): RateTile[] {
  if (data.rates === null) return [];
  const { exPerDiv, chaosPerDiv } = data.rates;
  const ex = data.items.find((i) => i.itemId === EXALTED);
  const chaos = data.items.find((i) => i.itemId === CHAOS);
  const inverse = (orb: MarketPriceItem | undefined) => ({
    change24h: ratioChange(0, orb?.change24h ?? null),
    change7d: ratioChange(0, orb?.change7d ?? null),
    line: orb === undefined || orb.spark7d === null ? null : ratioLine(null, lineOf(orb)),
  });
  return [
    { base: "divine", quote: "exalted", value: exPerDiv, ...inverse(ex) },
    { base: "divine", quote: "chaos", value: chaosPerDiv, ...inverse(chaos) },
    {
      base: "chaos",
      quote: "exalted",
      value: exPerDiv / chaosPerDiv,
      change24h: ratioChange(chaos?.change24h ?? null, ex?.change24h ?? null),
      change7d: ratioChange(chaos?.change7d ?? null, ex?.change7d ?? null),
      line: !chaos?.spark7d || !ex?.spark7d ? null : ratioLine(lineOf(chaos), lineOf(ex)),
    },
  ];
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function categoryMoves(data: MarketPricesResponse, window: OverviewWindow): CategoryMove[] {
  return data.categories
    .map((category) => {
      const own = data.items.filter((i) => i.railCategory === category.type && !QUOTE_CURRENCIES.has(i.itemId));
      const changes = own
        .filter((i) => (turnoverDivPerHour(i) ?? 0) >= LIQUID_DIV_PER_HOUR)
        .map((i) => changeOf(i, window))
        .filter((c): c is number => c !== null);
      return {
        category,
        change: changes.length < MIN_CATEGORY_ITEMS ? null : median(changes),
        estimated: own.some((i) => i.volumeSource === "ninja"),
        turnover: own.reduce((sum, i) => sum + (turnoverDivPerHour(i) ?? 0), 0),
      };
    })
    .filter((c) => c.turnover > 0)
    .sort((a, b) => b.turnover - a.turnover);
}

/** The first day of a league has no 24-hour change anywhere; the page then offers 7 days only. */
export const hasDayChanges = (data: MarketPricesResponse): boolean => data.items.some((i) => i.change24h !== null && !QUOTE_CURRENCIES.has(i.itemId));

export function marketOverview(data: MarketPricesResponse, window: OverviewWindow): MarketOverview {
  const goods = data.items.filter((i) => !QUOTE_CURRENCIES.has(i.itemId));
  const moved = goods
    .filter((i) => (turnoverDivPerHour(i) ?? 0) >= MOVER_DIV_PER_HOUR)
    .map((item) => ({ item, change: changeOf(item, window) }))
    .filter((m): m is { item: MarketPriceItem; change: number } => m.change !== null);
  const list = (rows: Array<{ item: MarketPriceItem }>): MarketPriceItem[] => rows.slice(0, LIST_LENGTH).map((r) => r.item);
  return {
    tiles: rateTiles(data),
    risers: list(moved.filter((m) => m.change > 0).sort((a, b) => b.change - a.change)),
    fallers: list(moved.filter((m) => m.change < 0).sort((a, b) => a.change - b.change)),
    traded: goods
      .filter((i) => turnoverDivPerHour(i) !== null)
      .sort((a, b) => (turnoverDivPerHour(b) ?? 0) - (turnoverDivPerHour(a) ?? 0))
      .slice(0, LIST_LENGTH),
    categories: categoryMoves(data, window),
  };
}
