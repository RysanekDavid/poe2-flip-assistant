import { droppedText, type AskSet } from "./asks";
import { unknownPrice, type PriceConfidence, type PriceQuote } from "./contract";

/**
 * Asks → a price, by what the number is for.
 *
 * - `buy`: what one more of these costs. The cheapest ask is often gone or bait, so the price is
 *   the third cheapest seller's (range: second cheapest to median).
 * - `sell`: what an item like this can be expected to fetch. Unsold listings are the overpriced
 *   survivors, so the price is the 25th percentile of the cheapest 20, never their median (range:
 *   10th to 50th percentile).
 */
export const PRICE_USES = ["buy", "sell"] as const;
export type PriceUse = (typeof PRICE_USES)[number];

export const MIN_SELLERS = 3;
/** Listings up to this multiple of the price count as buyable near it. */
export const DEPTH_BAND = 1.25;
/** Past this many matches the cheapest 20 are the worst of a mixed bag. */
const BROAD_MATCHES = 1000;

export interface EstimateContext {
  league: string;
  capturedAt: number;
  /** Listings the search matched in total. */
  matched: number;
  queryUrl: string | null;
}

/** Quantile of an ascending, non-empty list, linear between neighbours. */
export function quantile(sorted: readonly number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const lower = sorted[Math.floor(at)];
  const upper = sorted[Math.ceil(at)];
  if (lower == null || upper == null) throw new Error("quantile of an empty list");
  return lower + (upper - lower) * (at - Math.floor(at));
}

function askConfidence(sellers: number, low: number, high: number, matched: number): PriceConfidence {
  const spread = high / low;
  if (sellers >= 15 && spread <= DEPTH_BAND && matched <= BROAD_MATCHES) return "high";
  return sellers >= 8 && spread <= 3 ? "medium" : "low";
}

function band(use: PriceUse, asks: readonly number[]): { value: number; low: number; high: number } {
  if (use === "sell") return { value: quantile(asks, 0.25), low: quantile(asks, 0.1), high: quantile(asks, 0.5) };
  const [, second, third] = asks;
  if (second == null || third == null) throw new Error("a buy price needs three sellers");
  return { value: third, low: second, high: Math.max(third, quantile(asks, 0.5)) };
}

const HOW: Record<PriceUse, string> = {
  buy: "third cheapest seller",
  sell: "25th percentile of the cheapest asks, one per seller",
};

export function estimatePrice(use: PriceUse, set: AskSet, ctx: EstimateContext): PriceQuote {
  const sellers = set.perSeller.length;
  const dropped = droppedText(set.dropped);
  const tail = dropped === "" ? "" : `; ${dropped}`;
  if (sellers < MIN_SELLERS) {
    const reason = `only ${sellers} usable seller(s) of ${ctx.matched} match(es), ${MIN_SELLERS} needed${tail}`;
    return unknownPrice(ctx.league, reason, { sellers, matched: ctx.matched, capturedAt: ctx.capturedAt, queryUrl: ctx.queryUrl });
  }
  const { value, low, high } = band(use, set.perSeller);
  return {
    status: "priced",
    league: ctx.league,
    value,
    low,
    high,
    sellers,
    matched: ctx.matched,
    depth: set.all.filter((d) => d <= value * DEPTH_BAND).length,
    kind: "ask",
    source: "trade2",
    capturedAt: ctx.capturedAt,
    confidence: askConfidence(sellers, low, high, ctx.matched),
    reason: `${HOW[use]}, ${sellers} sellers${tail}`,
    queryUrl: ctx.queryUrl,
  };
}
