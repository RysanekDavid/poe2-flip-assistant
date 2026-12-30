import { fetchAll } from "../api/ninjaClient";
import { config } from "../config/env";
import { fireAlert, pruneAlertFeed } from "../core/alertEngine";
import { loadCxMarketView, type CxMarketView } from "../core/cx/cxItemMarkets";
import { cxHistoryProblem, pruneCxMarketHistory, syncCxHistory } from "../core/cx/cxIngest";
import { pruneCxPriceShadow, syncCxPriceShadow } from "../core/cx/cxPriceShadow";
import { leagueStartProblem, syncLeagueStart } from "../core/cx/leagueStart/backfill";
import { fireLeagueStartAlerts } from "../core/cx/leagueStart/dailyAlert";
import { trackCxOutcomes } from "../core/cx/cxOutcomes";
import { scoreItem } from "../core/flipModel";
import { getPolledLeagues, leagueForUser, sameLeague } from "../core/leagueUsers";
import { type Currency, type ExchangeRates } from "../core/priceEngine";
import { resolveRates } from "../core/rates";
import { LIVE_RATE_SOURCES, refreshCxRatesIfStale, type RateSources } from "../core/rateSync";
import { withHeartbeat } from "../core/heartbeat";
import { advanceTrends, type TrendEvent } from "../core/trendAlerts";
import { pruneMarginHistory } from "../db/craftQueries";
import { insertSnapshots, pruneObservations, pruneSnapshots } from "../db/marketQueries";
import { listUsers, type UserPublic } from "../db/userQueries";
import { getWatchlistForLeague, manualAgeMs, type WatchItem } from "../db/watchlistQueries";
import { roundPrice } from "../lib/format";
import type { PricedItem } from "../api/types";

/**
 * The poll cycle, across every league someone is actually looking at.
 *
 * Leagues run SEQUENTIALLY through the shared ninja limiter — the whole point of the cap in
 * leagueUsers is that this stays inside the budget: ~13 requests per league per hour (responses
 * are cached for an hour) against 144/h, so four leagues is ~52/h.
 *
 * Alerts are evaluated per league against the users who are viewing it, using only the watchlist
 * rows added under that league: a threshold recorded against one economy is not a signal in
 * another.
 */

/** > ~200% "spread" is never a real flip — it's a bad manual price (wrong currency/typo). */
const SANE_MAX_MARGIN = 200;

/** One poll tick: refresh rates once, then sweep each polled league in turn. */
export async function runCycle(): Promise<void> {
  const started = new Date().toISOString();
  const leagues = getPolledLeagues();
  console.log(`[poll ${started}] leagues: ${leagues.join(", ")}`);

  // GGG's hourly currency-exchange digest — ONE request covers every league, so this runs before
  // the sweeps and serves all of them. Fail-quiet: a CDN hiccup must not abort the cycle.
  await refreshRatesTracked(leagues);

  for (const league of leagues) {
    try {
      await withHeartbeat("ninja-sweep", league, () => sweepLeague(league));
    } catch (err: unknown) {
      // One league's outage must not cost the others their cycle.
      console.error(`[poll] "${league}" failed:`, err instanceof Error ? err.message : err);
    }
  }

  // Fill gaps in the stored exchange history AFTER the sweeps, so a cold backfill (bounded,
  // 2s between requests) never delays fresh ninja prices. Fail-quiet like the refresh above.
  await syncHistoryTracked(leagues);
  await priceShadowTracked(leagues);
  await leagueStartTracked(leagues);
  for (const league of leagues) trackOutcomes(league);

  // Retention is global, not per league — run it once the sweeps have added this tick's rows.
  const note = await withHeartbeat("prune", "", pruneAll);
  console.log(`[poll] cycle done — ${note}`);
}

function pruneAll(): string {
  const pruned = pruneSnapshots(config.retentionDays);
  pruneObservations(); // age out stale price-book observations
  pruneMarginHistory(config.retentionDays); // keep craft EV history bounded like everything else
  const cxPruned = pruneCxMarketHistory(); // null = not due (hourly)
  const cxNote = cxPruned == null ? "" : `, ${cxPruned} exchange market-hour(s) older than ${config.cx.historyDays}d`;
  const shadowPruned = pruneCxPriceShadow(); // null = not due (hourly)
  const shadowNote = shadowPruned == null ? "" : `, ${shadowPruned} shadow price(s) older than ${config.retentionDays}d`;
  const alerts = pruneAlertFeed(); // null = not due (hourly)
  const alertNote = alerts == null ? "" : `, ${alerts} alert(s) older than ${config.alertRetention.days}d`;
  return `pruned ${pruned} snapshot(s) older than ${config.retentionDays}d${alertNote}${cxNote}${shadowNote}`;
}

const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * The rate refresh logs and swallows a failed digest by design (the cycle must go on), so the
 * heartbeat watches the fetch itself to tell "nothing was stale" apart from "GGG's CDN is down".
 */
async function refreshRatesTracked(leagues: readonly string[]): Promise<void> {
  let failure: string | null = null;
  const sources: RateSources = {
    ...LIVE_RATE_SOURCES,
    digest: async () => {
      try {
        return await LIVE_RATE_SOURCES.digest();
      } catch (err: unknown) {
        failure = `digest fetch failed: ${errText(err)}`;
        throw err;
      }
    },
  };
  await withHeartbeat("cx-rates", "", () => refreshCxRatesIfStale(leagues, sources), { problem: () => failure });
}

/** The backfill reports its own attempts and failure back-offs; cxHistoryProblem judges them. */
async function syncHistoryTracked(leagues: readonly string[]): Promise<void> {
  await withHeartbeat("cx-history", "", () => syncCxHistory(leagues), { problem: cxHistoryProblem });
}

/**
 * Shadow CX prices for the stored hours (no network). A throw is heartbeat-recorded and logged,
 * never fatal to the cycle: nothing user-facing depends on it yet.
 */
async function priceShadowTracked(leagues: readonly string[]): Promise<void> {
  try {
    await withHeartbeat("cx-price-shadow", "", () => syncCxPriceShadow(leagues));
  } catch (err: unknown) {
    console.error("[cx-shadow] failed:", errText(err));
  }
}

/**
 * League-start curves: date league starts and fold their first days from the digest archive, then
 * send the day's sell-now alert. Off with LEAGUE_START_BACKFILL_ENABLED=false. A throw (DB error,
 * a bug) is heartbeat-recorded and logged, never fatal to the cycle.
 */
async function leagueStartTracked(leagues: readonly string[]): Promise<void> {
  if (!config.leagueStart.backfillEnabled) return;
  try {
    await withHeartbeat("cx-start-backfill", "", () => syncLeagueStart(), { problem: leagueStartProblem });
    const alerted = fireLeagueStartAlerts(leagues);
    if (alerted.length > 0) console.log(`[league-start] day alert sent for ${alerted.join(", ")}`);
  } catch (err: unknown) {
    console.error("[league-start] failed:", errText(err));
  }
}

/** Settle and publish exchange edges for the outcome log. A failure is logged, never fatal. */
function trackOutcomes(league: string): void {
  try {
    const { resolved, published } = trackCxOutcomes(league);
    if (resolved + published > 0) console.log(`[cx-outcomes] "${league}" resolved ${resolved}, published ${published}`);
  } catch (err: unknown) {
    console.error(`[cx-outcomes] "${league}" failed:`, err instanceof Error ? err.message : err);
  }
}

/** Fetch, store and alert for a single league. */
async function sweepLeague(league: string): Promise<void> {
  const { items } = await fetchAll(league);
  const stored = insertSnapshots(league, items);
  console.log(`[poll] "${league}" stored ${stored}/${items.length} new snapshots`);

  // Same ladder the UI reads, deliberately: alerting on ninja-only rates while every panel showed
  // cx rates meant a row could read X% on screen and fire at Y%.
  const resolved = resolveRates(league);
  const rates = resolved?.rates ?? null;
  if (rates == null) console.warn(`[poll] "${league}" has no usable Div/Ex/Chaos rates — skipping spread eval`);
  else console.log(`[poll] "${league}" rates from ${resolved?.source}`);

  const byId = new Map<string, PricedItem>(items.map((i) => [i.itemId, i]));
  const cx = loadCxMarketView(league, items);
  const viewers = usersViewing(league);
  const watches = viewers.map((user) => ({ user, rows: getWatchlistForLeague(user.id, league) }));
  // Every market item's state advances every sweep, watched or not — so someone who starts
  // watching an item mid-trend inherits its real state instead of a stale one.
  const trends = advanceTrends(league, items);
  console.log(`[poll] "${league}" evaluating watchlists for ${viewers.length} user(s)`);
  for (const { user, rows } of watches) {
    for (const watch of rows) {
      const current = byId.get(watch.item_id);
      if (!current) continue;
      if (rates != null) fireSpreadAlert(user.id, league, watch, current, rates, cx);
      const trend = trends.get(watch.item_id);
      if (trend != null) fireTrendAlert(user.id, league, watch, trend);
    }
  }
}

/**
 * The accounts whose current view is this league — the only ones its alerts belong to.
 *
 * Compared case-insensitively on purpose. getPolledLeagues emits canonical spellings, but a row
 * stamped before canonicalization existed would otherwise match no swept league at all and that
 * user would silently never be alerted again.
 */
function usersViewing(league: string): UserPublic[] {
  return listUsers().filter((u) => sameLeague(leagueForUser(u.id), league));
}

/** REAL-mode spread alert only; the market estimate is context, not a signal. */
function fireSpreadAlert(
  userId: number,
  league: string,
  w: WatchItem,
  current: PricedItem,
  rates: ExchangeRates,
  cx: CxMarketView | null,
): void {
  const ageMs = manualAgeMs(w.manual_set_at);
  const fresh = ageMs != null && ageMs <= config.manualStaleHours * 3600_000;
  const mBuy =
    fresh && w.manual_buy_exalt != null
      ? { amount: w.manual_buy_exalt, ccy: (w.manual_buy_ccy ?? "EXALT") as Currency }
      : null;
  const mSell =
    fresh && w.manual_sell_chaos != null
      ? { amount: w.manual_sell_chaos, ccy: (w.manual_sell_ccy ?? "CHAOS") as Currency }
      : null;

  const flip = scoreItem(current, rates, mBuy, mSell, cx?.byItemId.get(w.item_id) ?? null);
  if (flip.mode !== "REAL" || flip.marginPct < w.buy_threshold_pct || flip.marginPct > SANE_MAX_MARGIN) return;
  const market = `${flip.source === "cx" ? "exchange" : "no exchange edge, preset target"} ~${flip.edgePct.toFixed(0)}%`;
  fireAlert(userId, league, {
    type: "SPREAD",
    itemId: w.item_id,
    itemName: w.item_name,
    message: `${flip.marginPct.toFixed(1)}% — buy ${roundPrice(flip.buyExalt)}ex → sell ${roundPrice(flip.sellChaos)}c · ${market}`,
    value: flip.marginPct,
    threshold: w.buy_threshold_pct,
  });
}

function fireTrendAlert(userId: number, league: string, w: WatchItem, event: TrendEvent): void {
  fireAlert(userId, league, { ...event, itemId: w.item_id, itemName: w.item_name });
}
