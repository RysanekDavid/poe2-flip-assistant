import type { CxShadowPrice } from "../../cx/cxPricing";
import { unknownPrice, type KnownPrice, type PriceConfidence, type PriceQuote } from "./contract";
import { hoursText } from "./freshness";

/**
 * One exchange material → a price. GGG's exchange digest first (completed trades, by the hour),
 * poe.ninja second. Pure: the caller loads both sides for one explicit league.
 */
export interface NinjaPrice {
  /** Divine per item. */
  div: number;
  /** Exchange volume poe.ninja reported, when it did. */
  volume: number | null;
  fetchedAtMs: number;
}

export interface MaterialEvidence {
  /** The item's digest prices of the last RANGE_HOURS, any order. Carried rows are ignored: no trade happened. */
  hours: readonly CxShadowPrice[];
  ninja: NinjaPrice | null;
}

/** The price range covers a day, so it shows how much the hour you buy in matters. */
export const RANGE_HOURS = 24;

const HOUR_MS = 3_600_000;
const LIQUID = { units: 100, div: 50 } as const;
const THIN = { units: 10, div: 5 } as const;

/** Weighted quantile: the first price at which `q` of the units had traded at or below it. */
function weightedQuantile(rows: ReadonlyArray<{ price: number; units: number }>, q: number): number {
  const sorted = [...rows].sort((a, b) => a.price - b.price);
  const total = sorted.reduce((s, r) => s + r.units, 0);
  let seen = 0;
  for (const r of sorted) {
    seen += r.units;
    if (seen >= total * q) return r.price;
  }
  throw new Error("weighted quantile of no trades");
}

function tradeConfidence(units: number, div: number, spread: number): PriceConfidence {
  if (units < THIN.units && div < THIN.div) return "low";
  return (units >= LIQUID.units || div >= LIQUID.div) && spread <= 1.5 ? "high" : "medium";
}

/** Volume-weighted price of the trades inside `maxAgeMs`, or null when nothing traded in it. */
function fromDigest(league: string, hours: readonly CxShadowPrice[], nowMs: number, maxAgeMs: number): KnownPrice | null {
  const traded = hours.filter((h) => h.method !== "carried" && h.units > 0 && nowMs - h.tradedHour * 1000 <= RANGE_HOURS * HOUR_MS);
  const recent = traded.filter((h) => nowMs - h.tradedHour * 1000 <= maxAgeMs);
  if (recent.length === 0) return null;
  const units = recent.reduce((s, h) => s + h.units, 0);
  const value = recent.reduce((s, h) => s + h.volumeDiv, 0) / units;
  const day = traded.map((h) => ({ price: h.priceDiv, units: h.units }));
  const low = Math.min(value, weightedQuantile(day, 0.1));
  const high = Math.max(value, weightedQuantile(day, 0.9));
  const dayUnits = traded.reduce((s, h) => s + h.units, 0);
  const dayDiv = traded.reduce((s, h) => s + h.volumeDiv, 0);
  return {
    status: "priced", league, value, low, high, sellers: null, matched: null, depth: null, kind: "trade", source: "cx",
    capturedAt: Math.max(...recent.map((h) => h.tradedHour)) * 1000,
    confidence: tradeConfidence(dayUnits, dayDiv, high / low),
    reason: `average of ${Math.round(units)} traded on the exchange over ${recent.length} hour(s); range of the last ${RANGE_HOURS} h`,
    queryUrl: null,
  };
}

function fromNinja(league: string, n: NinjaPrice): KnownPrice {
  return {
    status: "priced", league, value: n.div, low: n.div, high: n.div, sellers: null, matched: null, depth: null, kind: "trade", source: "ninja",
    capturedAt: n.fetchedAtMs,
    // one number without a range is never "high", however much was traded
    confidence: (n.volume ?? 0) >= LIQUID.units ? "medium" : "low",
    reason: "poe.ninja exchange price; no recent trade in the exchange digest, range unknown",
    queryUrl: null,
  };
}

export function materialPrice(league: string, evidence: MaterialEvidence, nowMs: number, maxAgeMs: number): PriceQuote {
  const traded = fromDigest(league, evidence.hours, nowMs, maxAgeMs);
  if (traded != null) return traded;
  const n = evidence.ninja;
  if (n == null) return unknownPrice(league, `no exchange trade and no poe.ninja price in ${league}`);
  if (!(n.div > 0)) return unknownPrice(league, `poe.ninja has no positive price in ${league}`, { capturedAt: n.fetchedAtMs });
  const age = nowMs - n.fetchedAtMs;
  if (age > maxAgeMs) {
    return unknownPrice(league, `no recent exchange trade and the poe.ninja price is ${hoursText(age)} old, over the ${hoursText(maxAgeMs)} limit`, {
      capturedAt: n.fetchedAtMs,
    });
  }
  return fromNinja(league, n);
}

/** Divine is the unit every price is in. */
export function divineQuote(league: string, nowMs: number): KnownPrice {
  return {
    status: "priced", league, value: 1, low: 1, high: 1, sellers: null, matched: null, depth: null, kind: "trade", source: "cx",
    capturedAt: nowMs, confidence: "high", reason: "the unit every price is in", queryUrl: null,
  };
}
