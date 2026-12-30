import type { PublicTrade } from "../../../api/tradePublic";
import { MAX_FETCH_IDS } from "../../../api/tradePublic";
import { parseListing, type Listing } from "../../../api/tradeListing";
import { insertCraftPrice, latestCraftPrice } from "../../../db/craftPriceQueries";
import { tradeSearchPageUrl } from "../../../lib/tradeLink";
import type { DivRates } from "../../listingPrice";
import { SAMPLE_LISTINGS, usableAsks } from "./asks";
import { unknownPrice, type PriceQuote } from "./contract";
import { estimatePrice, MIN_SELLERS } from "./estimate";
import { expireQuote, maxPriceAgeMs } from "./freshness";
import { loadMaterialPrices } from "./materials";
import { specKey, type PriceSpec } from "./specs";

/**
 * The craft engine's price desk for ONE league. `materials` and `stored` read the database only;
 * `price` may spend trade2 budget (one search, up to two fetches) when the stored price is too old.
 *
 * A failed request throws (TradeRateLimitedError, TradeHttpError): a caller working through a list
 * must stop on a 429 or 403, and an outage must not be stored as "this item has no price".
 */
export interface PricingDeps {
  league: string;
  /** League launch in epoch ms, or null when not known (stricter age limits apply). */
  leagueStartMs: number | null;
  trade: PublicTrade;
  /** Current rates of `league`, or null when no source is fresh. */
  rates: (nowMs: number) => DivRates | null;
  now?: () => number;
  /** Sees every search with its listings, e.g. to keep the raw market state. */
  onSearch?: (seen: SearchSeen) => void;
}

export interface SearchSeen {
  spec: PriceSpec;
  searchId: string;
  queryUrl: string;
  matched: number;
  capturedAt: number;
  rates: DivRates;
  /** Unparsed fetch entries, cheapest first. */
  raw: unknown[];
  quote: PriceQuote;
}

export interface CraftPricing {
  /** Exchange materials by catalog exchange id. */
  materials(ids: readonly string[]): Map<string, PriceQuote>;
  /** The stored price while it is fresh, otherwise unknown with the reason. Never a request. */
  stored(spec: PriceSpec): PriceQuote;
  /** The stored price while it is fresh, otherwise a new search. */
  price(spec: PriceSpec): Promise<PriceQuote>;
}

/** Both uses read the 20 cheapest; a base needs only the first ten when those name enough sellers. */
async function readListings(deps: PricingDeps, spec: PriceSpec, ids: readonly string[], searchId: string, rates: DivRates): Promise<{ raw: unknown[]; listings: Listing[] }> {
  const raw: unknown[] = [];
  let listings: Listing[] = [];
  const wanted = ids.slice(0, SAMPLE_LISTINGS);
  for (let i = 0; i < wanted.length; i += MAX_FETCH_IDS) {
    raw.push(...(await deps.trade.fetchRaw(wanted.slice(i, i + MAX_FETCH_IDS), searchId)));
    listings = raw.map(parseListing).filter((l): l is Listing => l != null);
    if (spec.use === "buy" && usableAsks(listings, rates).perSeller.length > MIN_SELLERS) break;
  }
  return { raw, listings };
}

async function searchPrice(deps: PricingDeps, spec: PriceSpec, now: () => number): Promise<PriceQuote> {
  const rates = deps.rates(now());
  // refused before the search: without rates nothing could be read from its answer
  if (rates == null) return unknownPrice(deps.league, `no fresh Exalted and Chaos rates in ${deps.league}`);
  const search = await deps.trade.search(deps.league, spec.query);
  const capturedAt = now();
  const { raw, listings } = await readListings(deps, spec, search.ids, search.id, rates);
  const queryUrl = tradeSearchPageUrl(deps.league, search.id);
  const quote = estimatePrice(spec.use, usableAsks(listings, rates), { league: deps.league, capturedAt, matched: search.total, queryUrl });
  insertCraftPrice({ priceKey: specKey(spec), quote, query: spec.query, rates });
  deps.onSearch?.({ spec, searchId: search.id, queryUrl, matched: search.total, capturedAt, rates, raw, quote });
  return quote;
}

export function createCraftPricing(deps: PricingDeps): CraftPricing {
  const { league, leagueStartMs } = deps;
  if (league.trim() === "") throw new Error("craft pricing: no league given");
  const now = deps.now ?? Date.now;
  const inFlight = new Map<string, Promise<PriceQuote>>();

  const stored = (spec: PriceSpec): PriceQuote => {
    const last = latestCraftPrice(league, specKey(spec));
    if (last == null) return unknownPrice(league, `never searched in ${league}`);
    return expireQuote(last, now(), maxPriceAgeMs("gear", now(), leagueStartMs));
  };

  /** A fresh "too few sellers" answer is an answer: asking again at once would only spend budget. */
  const isFresh = (spec: PriceSpec): boolean => {
    const last = latestCraftPrice(league, specKey(spec));
    return last?.capturedAt != null && now() - last.capturedAt <= maxPriceAgeMs("gear", now(), leagueStartMs);
  };

  return {
    materials: (ids) => loadMaterialPrices({ league, ids, nowMs: now(), leagueStartMs }),
    stored,
    price(spec) {
      if (isFresh(spec)) return Promise.resolve(stored(spec));
      const key = specKey(spec);
      const running = inFlight.get(key);
      if (running != null) return running;
      const job = searchPrice(deps, spec, now).finally(() => inFlight.delete(key));
      inFlight.set(key, job);
      return job;
    },
  };
}
