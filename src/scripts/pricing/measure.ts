import { createPublicTrade, type PublicTrade } from "../../api/tradePublic";
import { setMaxInlineWaitMs } from "../../api/tradeClient";
import { TradeHttpError, TradeRateLimitedError } from "../../api/tradeErrors";
import type { KnownPrice, PriceQuote } from "../../core/craft/pricing/contract";
import { createCraftPricing } from "../../core/craft/pricing/service";
import { syncCxHistory } from "../../core/cx/cxIngest";
import { syncCxPriceShadow } from "../../core/cx/cxPriceShadow";
import { resolveRates } from "../../core/rates";
import { refreshCxRatesIfStale } from "../../core/rateSync";
import { BOW_PLAN, type PlannedSearch } from "./bowPlan";
import type { RawStore } from "./rawStore";

/**
 * Runs named searches of the bow plan and saves what each one saw. Read-only and anonymous. It
 * stops on the first refusal (429, 403) or when the search cap of the output folder is reached.
 */
export const USER_AGENT = "read-only-price-check/1.0 (anonymous, low volume)";
/** Over all runs into one output folder. */
export const MAX_SEARCHES = 25;
/** Conquerors of Wraeclast launch; a league measured with another start only gets stricter ages. */
const LEAGUE_STARTS: Readonly<Record<string, string>> = { "Conquerors of Wraeclast": "2026-12-11T19:00:00Z" };
/** The 6 h fetch rule paces fetches 22 s apart, searches 36 s: waits are normal here, not errors. */
export const MAX_WAIT_MS = 180_000;

/** Charges the folder's search ledger before each search goes out, and refuses past the cap. */
function cappedTrade(trade: PublicTrade, store: RawStore, planId: () => string): PublicTrade {
  return {
    fetchRaw: (ids, searchId) => trade.fetchRaw(ids, searchId),
    search(league, query) {
      if (store.searchesUsed() >= MAX_SEARCHES) throw new Error(`search cap reached: ${MAX_SEARCHES} searches used in ${store.dir}`);
      store.chargeSearch(planId());
      return trade.search(league, query);
    },
  };
}

export const mustStop = (e: unknown): boolean => e instanceof TradeRateLimitedError || (e instanceof TradeHttpError && (e.status === 429 || e.status === 403));

const f = (n: number): string => (n >= 10 ? n.toFixed(1) : n.toFixed(2));
const knownText = (q: KnownPrice): string =>
  `${f(q.value)} div (${f(q.low)}-${f(q.high)}), ${q.sellers ?? "?"} sellers, ${q.depth ?? "?"} near it, ${q.matched ?? "?"} matches, ${q.confidence}`;
export const quoteText = (q: PriceQuote): string => (q.status === "priced" ? knownText(q) : `unknown: ${q.reason}`);

async function loadExchange(league: string): Promise<void> {
  await refreshCxRatesIfStale([league]);
  await syncCxHistory([league]);
  syncCxPriceShadow([league]);
}

export async function measure(store: RawStore, league: string, planned: readonly PlannedSearch[], materials: readonly string[]): Promise<void> {
  setMaxInlineWaitMs(MAX_WAIT_MS);
  await loadExchange(league);
  let current = "";
  const start = LEAGUE_STARTS[league];
  const pricing = createCraftPricing({
    league,
    leagueStartMs: start == null ? null : Date.parse(start),
    trade: cappedTrade(createPublicTrade(USER_AGENT), store, () => current),
    rates: (nowMs) => resolveRates(league, nowMs)?.rates ?? null,
    onSearch: (seen) => store.saveCapture(current, league, seen),
  });
  const rates = resolveRates(league);
  if (rates == null) throw new Error(`no exchange rates for ${league}`);
  console.log(`${league}: 1 div = ${rates.rates.exaltPerDivine.toFixed(1)} ex = ${rates.rates.chaosPerDivine.toFixed(2)} chaos (${rates.source})`);
  for (const [id, q] of pricing.materials(materials)) console.log(`material ${id}: ${quoteText(q)}`);
  for (const p of planned) {
    current = p.id;
    try {
      console.log(`${p.id}: ${quoteText(await pricing.price(p.spec))}`);
    } catch (e) {
      if (!mustStop(e)) throw e;
      console.error(`STOPPED at ${p.id}: ${e instanceof Error ? e.message : String(e)}`);
      process.exitCode = 1;
      break;
    }
  }
  console.log(`searches used in this folder: ${store.searchesUsed()} of ${MAX_SEARCHES}`);
}

/** Plan entries by exact id, in plan order; an unknown id is an error, not an empty run. */
export function pickPlan(ids: readonly string[]): PlannedSearch[] {
  const known = new Set(BOW_PLAN.map((p) => p.id));
  const wrong = ids.filter((id) => !known.has(id));
  if (wrong.length > 0) throw new Error(`unknown search(es): ${wrong.join(", ")}. Known: ${[...known].join(", ")}`);
  return BOW_PLAN.filter((p) => ids.includes(p.id));
}
