import type { Listing } from "../../../api/tradeListing";
import { ratedDiv, type DivRates } from "../../listingPrice";

/**
 * Listings → the asks a price may stand on. Only instant buyouts count: anyone can buy those at
 * the shown price, while a whisper listing can name any price and never answer. Each seller counts
 * once, at that seller's cheapest ask, so one shop cannot be the market.
 */
export interface AskSet {
  /** One ask per seller in Divine, cheapest first. */
  perSeller: number[];
  /** Every usable listing in Divine, cheapest first (for depth). */
  all: number[];
  dropped: { notInstant: number; mirrored: number; unpriced: number; currency: number };
}

/** How many of the cheapest listings a price reads. */
export const SAMPLE_LISTINGS = 20;

export function usableAsks(listings: readonly Listing[], rates: DivRates): AskSet {
  const dropped = { notInstant: 0, mirrored: 0, unpriced: 0, currency: 0 };
  const usable: Array<{ seller: string; div: number }> = [];
  for (const l of listings) {
    if (!l.instantBuyout) dropped.notInstant++;
    else if (l.mirrored) dropped.mirrored++;
    else if (l.price == null) dropped.unpriced++;
    else {
      const value = ratedDiv(l.price, rates);
      // listings without an account name all share "?" and so count as one seller: the safe side
      if (value == null) dropped.currency++;
      else usable.push({ seller: l.account, div: value });
    }
  }
  usable.sort((a, b) => a.div - b.div);
  const sample = usable.slice(0, SAMPLE_LISTINGS);
  const cheapest = new Map<string, number>();
  for (const a of sample) if (!cheapest.has(a.seller)) cheapest.set(a.seller, a.div);
  return { perSeller: [...cheapest.values()], all: sample.map((a) => a.div), dropped };
}

/** "3 dropped: 2 in an unusable currency, 1 not instant buyout", or "" when nothing was dropped. */
export function droppedText(d: AskSet["dropped"]): string {
  const parts = [
    [d.currency, "in an unusable currency"],
    [d.notInstant, "not instant buyout"],
    [d.unpriced, "without a price"],
    [d.mirrored, "mirrored"],
  ] as const;
  const seen = parts.filter(([n]) => n > 0);
  if (seen.length === 0) return "";
  return `${seen.reduce((s, [n]) => s + n, 0)} dropped: ${seen.map(([n, why]) => `${n} ${why}`).join(", ")}`;
}
