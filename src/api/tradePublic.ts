import { z } from "zod/v3";
import { buildTradeQuery, type TradeQuery } from "../lib/tradeLink";
import { sendTradeRequest } from "./tradeClient";
import { TradeAuthError, TradeHttpError } from "./tradeErrors";
import { FetchResponseSchema } from "./tradeListing";

/**
 * Anonymous, league-explicit trade2 access for shared market prices. Public leagues answer without
 * a login, so this path carries no cookie at all and takes the league on every call: a price must
 * never come from "whatever league the app defaults to". It spends the same per-IP budget as the
 * cookie callers, through the same limiter, governor and meter (sendTradeRequest).
 */
export interface PublicSearch {
  /** trade2's search id: the id a later fetch must quote and the trade site page opens. */
  id: string;
  /** Listing ids, cheapest first. trade2 returns at most 100 whatever the total. */
  ids: string[];
  total: number;
}

export interface PublicTrade {
  /** One search, price ascending. */
  search(league: string, query: TradeQuery): Promise<PublicSearch>;
  /** One fetch of at most 10 listings, entries unparsed; null = no longer served. */
  fetchRaw(ids: readonly string[], searchId: string): Promise<unknown[]>;
}

export const MAX_FETCH_IDS = 10;

const SearchSchema = z.object({ id: z.string().min(1), result: z.array(z.string()), total: z.number().int().nonnegative() });

/** TradeAuthError tells the user to refresh a cookie; an anonymous call has none to refresh. */
async function anonymous<T>(run: () => Promise<{ data: T }>): Promise<T> {
  try {
    return (await run()).data;
  } catch (e) {
    if (e instanceof TradeAuthError) throw new TradeHttpError("trade2 refused an anonymous request (403)", 403);
    throw e;
  }
}

export function createPublicTrade(userAgent: string): PublicTrade {
  const ua = userAgent.trim();
  if (ua === "") throw new Error("public trade2 access needs a User-Agent that says what is calling");
  const headers = (): Record<string, string> => ({ "Content-Type": "application/json", "User-Agent": ua });
  return {
    async search(league, query) {
      if (league.trim() === "") throw new Error("public trade2 search: no league given");
      const body = { query: buildTradeQuery(query), sort: { price: "asc" } };
      const path = `/search/poe2/${encodeURIComponent(league)}?realm=poe2`;
      const raw = await anonymous(() => sendTradeRequest<unknown>("post", path, headers, body));
      const parsed = SearchSchema.safeParse(raw);
      if (!parsed.success) throw new Error(`trade2 search response has an unexpected shape: ${parsed.error.issues[0]?.message ?? "invalid"}`);
      return { id: parsed.data.id, ids: parsed.data.result, total: parsed.data.total };
    },
    async fetchRaw(ids, searchId) {
      if (ids.length === 0 || ids.length > MAX_FETCH_IDS) throw new Error(`trade2 fetch takes 1-${MAX_FETCH_IDS} ids, got ${ids.length}`);
      const path = `/fetch/${ids.join(",")}?query=${searchId}&realm=poe2`;
      const raw = await anonymous(() => sendTradeRequest<unknown>("get", path, headers));
      const parsed = FetchResponseSchema.safeParse(raw);
      if (!parsed.success) throw new Error(`trade2 fetch response has an unexpected shape: ${parsed.error.issues[0]?.message ?? "invalid"}`);
      return parsed.data.result;
    },
  };
}
