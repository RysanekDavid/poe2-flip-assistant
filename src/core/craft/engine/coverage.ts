import type { PriceQuote } from "../pricing/contract";
import type { ListedSupply } from "./supply";

/** Item level decides what an item can roll, so a price only holds for the levels it was measured on. */

export class PriceCoverageError extends Error {
  override name = "PriceCoverageError";
}

export interface MeasuredPrice {
  id: string;
  quote: PriceQuote;
  /** Lowest item level the search asked for; null when it did not ask. */
  searchedFrom: number | null;
  /** Item levels of the listings behind the price. */
  listed: readonly number[];
  /** Their asks in Divine Orbs, cheapest first; listings in a currency without a rate are left out. */
  asks: readonly number[];
}

/** The listings behind a price, for how far they go. */
export const supplyOf = ({ quote, asks }: MeasuredPrice): ListedSupply => ({ asks, matched: quote.matched });

/**
 * The price of an item of this level. A search from a lower level finds the cheap low items first, so
 * its price holds for a higher item only when every listing read has that level. A search from a
 * higher level never saw the item at all.
 */
export function priceForLevel(m: MeasuredPrice, ilvl: number): PriceQuote {
  if (m.quote.status === "unknown") return m.quote;
  const from = m.searchedFrom ?? 1;
  if (from > ilvl) throw new PriceCoverageError(`price "${m.id}" was searched from item level ${from}, so it says nothing about an item of level ${ilvl}`);
  const lowest = Math.min(...m.listed);
  if (from < ilvl && !(m.listed.length > 0 && lowest >= ilvl)) {
    throw new PriceCoverageError(`price "${m.id}" was searched from item level ${from} and rests on ${m.listed.length > 0 ? `listings of level ${lowest}` : "no listing with a level"}: it is not the price of an item of level ${ilvl}`);
  }
  return m.quote;
}
