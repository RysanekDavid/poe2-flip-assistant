import { dayBeforePrices, latestPriceRows } from "../db/latestSnapshotQueries";
import type { MarketPricesResponse } from "../lib/marketPricesContract";
import { loadCxMarketView } from "./cx/cxItemMarkets";
import { buildMarketPrices } from "./marketPrices";
import { resolveRates } from "./rates";

/** One league's prices from the database: the body of both /api/market/prices and /api/market/overview. */
export function loadMarketPrices(league: string): MarketPricesResponse {
  const rows = latestPriceRows(league);
  return buildMarketPrices({
    league,
    rows,
    dayBefore: dayBeforePrices(league),
    cx: loadCxMarketView(league, rows),
    rates: resolveRates(league, Date.now(), rows),
  });
}
