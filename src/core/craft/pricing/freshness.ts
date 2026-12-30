import type { PriceQuote } from "./contract";
import { unknownPrice } from "./contract";

/**
 * How old a price may be and still count as "now". From the drift measured in the current league
 * (daily prices, days 1-17): a day-old material price was off by 18% in Divine in week one and by
 * 8% after it. No such series exists for gear, so its limits are a judgement.
 */
export type PriceGroup = "material" | "gear";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const FIRST_WEEK_DAYS = 7;

const MAX_AGE_HOURS: Record<PriceGroup, { firstWeek: number; later: number }> = {
  material: { firstWeek: 2, later: 6 },
  gear: { firstWeek: 6, later: 24 },
};

/** An unknown league start gets the first week's limits: too strict costs a refresh, too lax a wrong price. */
export function maxPriceAgeMs(group: PriceGroup, nowMs: number, leagueStartMs: number | null): number {
  const limits = MAX_AGE_HOURS[group];
  const later = leagueStartMs != null && nowMs - leagueStartMs >= FIRST_WEEK_DAYS * DAY_MS;
  return (later ? limits.later : limits.firstWeek) * HOUR_MS;
}

export const hoursText = (ms: number): string => `${(ms / HOUR_MS).toFixed(1)} h`;

/** `quote` while it is fresh, otherwise unknown with its age. An unknown quote expires the same way. */
export function expireQuote(quote: PriceQuote, nowMs: number, maxAgeMs: number): PriceQuote {
  if (quote.capturedAt == null) return quote;
  const age = nowMs - quote.capturedAt;
  if (age <= maxAgeMs) return quote;
  return unknownPrice(quote.league, `the last price is ${hoursText(age)} old, over the ${hoursText(maxAgeMs)} limit`, {
    capturedAt: quote.capturedAt,
    queryUrl: quote.queryUrl,
  });
}
