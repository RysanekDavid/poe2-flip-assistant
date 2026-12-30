import type Database from "better-sqlite3";
import { z } from "zod/v3";
import { PriceQuoteSchema, type PriceQuote } from "../core/craft/pricing/contract";
import type { DivRates } from "../core/listingPrice";
import { getDb } from "./database";

/** craft_price_quotes (craftPricingMigrations): append-only trade2 prices, always read by league. */

type Db = Database.Database;

export interface QuoteWrite {
  priceKey: string;
  quote: PriceQuote;
  /** The TradeQuery behind the price, so an old row still says what it priced. */
  query: unknown;
  rates: DivRates;
}

const RowSchema = z.object({
  league: z.string(),
  captured_at: z.number(),
  status: z.string(),
  value_div: z.number().nullable(),
  low_div: z.number().nullable(),
  high_div: z.number().nullable(),
  sellers: z.number(),
  matched: z.number(),
  depth: z.number().nullable(),
  confidence: z.string().nullable(),
  reason: z.string(),
  query_url: z.string().nullable(),
});

const COLUMNS = Object.keys(RowSchema.shape).join(", ");

/** The stored row as a quote; a row that does not form a valid price fails loudly. */
function toQuote(raw: unknown): PriceQuote {
  const r = RowSchema.parse(raw);
  return PriceQuoteSchema.parse({
    status: r.status,
    league: r.league,
    value: r.value_div ?? undefined,
    low: r.low_div ?? undefined,
    high: r.high_div ?? undefined,
    sellers: r.sellers,
    matched: r.matched,
    depth: r.depth,
    kind: "ask",
    source: "trade2",
    capturedAt: r.captured_at,
    confidence: r.confidence ?? undefined,
    reason: r.reason,
    queryUrl: r.query_url,
  });
}

/** Append one searched price. Rows are never updated: a second search is a second row. */
export function insertCraftPrice(w: QuoteWrite, db: Db = getDb()): void {
  const q = PriceQuoteSchema.parse(w.quote);
  if (q.capturedAt == null) throw new Error(`craft price ${w.priceKey}: a stored price needs its capture time`);
  const priced = q.status === "priced" ? q : null;
  if (priced != null && priced.source !== "trade2") throw new Error(`craft price ${w.priceKey}: only trade2 prices are stored here, got ${priced.source}`);
  db.prepare(
    `INSERT INTO craft_price_quotes (league, price_key, captured_at, status, value_div, low_div, high_div, sellers, matched,
       depth, confidence, reason, query_json, query_url, exalt_per_div, chaos_per_div)
     VALUES (@league, @priceKey, @capturedAt, @status, @value, @low, @high, @sellers, @matched,
       @depth, @confidence, @reason, @query, @queryUrl, @exalt, @chaos)`,
  ).run({
    league: q.league,
    priceKey: w.priceKey,
    capturedAt: q.capturedAt,
    status: q.status,
    value: priced?.value ?? null,
    low: priced?.low ?? null,
    high: priced?.high ?? null,
    sellers: q.sellers ?? 0,
    matched: q.matched ?? 0,
    depth: priced?.depth ?? null,
    confidence: priced?.confidence ?? null,
    reason: q.reason,
    query: JSON.stringify(w.query),
    queryUrl: q.queryUrl,
    exalt: w.rates.exaltPerDivine,
    chaos: w.rates.chaosPerDivine,
  });
}

/** Newest stored price of a spec in one league, whatever its age, or null when never searched there. */
export function latestCraftPrice(league: string, priceKey: string, db: Db = getDb()): PriceQuote | null {
  const row = db
    .prepare(`SELECT ${COLUMNS} FROM craft_price_quotes WHERE league = ? AND price_key = ? ORDER BY captured_at DESC LIMIT 1`)
    .get(league, priceKey);
  return row == null ? null : toQuote(row);
}

/** Every stored price of a spec in one league, oldest first. */
export function craftPriceHistory(league: string, priceKey: string, db: Db = getDb()): PriceQuote[] {
  return db
    .prepare(`SELECT ${COLUMNS} FROM craft_price_quotes WHERE league = ? AND price_key = ? ORDER BY captured_at`)
    .all(league, priceKey)
    .map(toQuote);
}
