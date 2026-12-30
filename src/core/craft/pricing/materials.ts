import { CX_HOUR_SECONDS } from "../../../api/cxClient";
import { shadowPricesBetween } from "../../../db/cxShadowQueries";
import { latestChangeRowsFor } from "../../../db/latestSnapshotQueries";
import { parseSqliteTimestamp } from "../../../lib/sqliteTime";
import type { CxShadowPrice } from "../../cx/cxPricing";
import type { PriceQuote } from "./contract";
import { maxPriceAgeMs } from "./freshness";
import { divineQuote, materialPrice, RANGE_HOURS, type NinjaPrice } from "./materialPrice";

/**
 * Prices of exchange materials in one league, from what the poller already stored: no request.
 * `ids` are catalog exchange ids ("perfect-exalted-orb" style, the same as poe.ninja item ids).
 */
export interface MaterialRequest {
  league: string;
  ids: readonly string[];
  nowMs: number;
  /** League launch, for the stricter first-week age limit; null when not known. */
  leagueStartMs: number | null;
}

const DIVINE_ID = "divine";

function digestHoursById(league: string, wanted: ReadonlySet<string>, nowMs: number): Map<string, CxShadowPrice[]> {
  const to = Math.floor(nowMs / 1000);
  const out = new Map<string, CxShadowPrice[]>();
  for (const p of shadowPricesBetween(league, to - RANGE_HOURS * CX_HOUR_SECONDS, to)) {
    if (!wanted.has(p.exchangeId)) continue;
    const list = out.get(p.exchangeId) ?? [];
    list.push(p);
    out.set(p.exchangeId, list);
  }
  return out;
}

export function loadMaterialPrices(req: MaterialRequest): Map<string, PriceQuote> {
  const { league, nowMs } = req;
  if (league.trim() === "") throw new Error("material prices: no league given");
  const wanted = new Set(req.ids);
  const digest = digestHoursById(league, wanted, nowMs);
  const ninja = new Map<string, NinjaPrice>(
    latestChangeRowsFor(league, [...wanted]).map((r) => [
      r.itemId,
      { div: r.baseValue, volume: r.volume, fetchedAtMs: parseSqliteTimestamp(r.fetchedAt) },
    ]),
  );
  const maxAge = maxPriceAgeMs("material", nowMs, req.leagueStartMs);
  const priceOf = (id: string): PriceQuote =>
    id === DIVINE_ID
      ? divineQuote(league, nowMs)
      : materialPrice(league, { hours: digest.get(id) ?? [], ninja: ninja.get(id) ?? null }, nowMs, maxAge);
  return new Map([...wanted].map((id) => [id, priceOf(id)]));
}
