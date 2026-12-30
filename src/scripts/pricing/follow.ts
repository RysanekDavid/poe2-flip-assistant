import { createPublicTrade, MAX_FETCH_IDS, type PublicTrade } from "../../api/tradePublic";
import { setMaxInlineWaitMs } from "../../api/tradeClient";
import { TradeHttpError } from "../../api/tradeErrors";
import { MAX_WAIT_MS, mustStop, USER_AGENT } from "./measure";
import { anonymousListing, isGone, type Capture, type RawStore, type StoredListing } from "./rawStore";

/**
 * Asks trade2 again about the listings the measurement saved: gone, repriced or still listed. Uses
 * fetches only, no searches. Each run is one checkpoint; run it about 1, 6 and 24 hours after the
 * measurement. Every record keeps the exact age, so a late run is still usable.
 */
export const GONE_CAVEAT =
  "A listing that disappeared is NOT proof of a sale: the seller may have sold it, used it, repriced it as a new listing, moved it to another tab or taken it down.";

export type FollowState = "gone" | "repriced" | "listed" | "unchecked";

export interface FollowRecord {
  id: string;
  planId: string;
  state: FollowState;
  ageHours: number;
  before: StoredListing["price"];
  after: StoredListing["price"];
}

interface Watched {
  listing: StoredListing;
  capture: Capture;
}

/** Each listing once, under the first search that saw it, grouped by that search's id. */
export function watchList(captures: readonly Capture[]): Map<string, Watched[]> {
  const seen = new Set<string>();
  const bySearch = new Map<string, Watched[]>();
  for (const capture of captures) {
    for (const listing of capture.listings) {
      if (seen.has(listing.id)) continue;
      seen.add(listing.id);
      bySearch.set(capture.searchId, [...(bySearch.get(capture.searchId) ?? []), { listing, capture }]);
    }
  }
  return bySearch;
}

/** `answer` = the fetch entries, or null when trade2 no longer served the search id. */
export function followRecords(watched: readonly Watched[], answer: readonly unknown[] | null, salt: string, nowMs: number): FollowRecord[] {
  const now = new Map<string, StoredListing>();
  for (const raw of answer ?? []) {
    if (isGone(raw)) continue;
    const l = anonymousListing(raw, salt);
    if (l != null) now.set(l.id, l);
  }
  return watched.map(({ listing, capture }) => {
    const after = now.get(listing.id)?.price ?? null;
    const same = after?.amount === listing.price?.amount && after?.currency === listing.price?.currency;
    const state: FollowState = answer == null ? "unchecked" : !now.has(listing.id) ? "gone" : same ? "listed" : "repriced";
    const ageHours = Number(((nowMs - Date.parse(capture.capturedAt)) / 3_600_000).toFixed(2));
    return { id: listing.id, planId: capture.planId, state, ageHours, before: listing.price, after };
  });
}

/** null = trade2 no longer serves this search id: "not checked", never "gone". */
async function askAgain(trade: PublicTrade, ids: readonly string[], searchId: string): Promise<unknown[] | null> {
  try {
    return await trade.fetchRaw(ids, searchId);
  } catch (e) {
    if (e instanceof TradeHttpError && (e.status === 400 || e.status === 404)) {
      console.warn(`search ${searchId} is no longer served (${e.status}): ${ids.length} listing(s) not checked`);
      return null;
    }
    throw e;
  }
}

const countOf = (records: readonly FollowRecord[], state: FollowState): number => records.filter((r) => r.state === state).length;

function report(records: readonly FollowRecord[]): void {
  for (const planId of new Set(records.map((r) => r.planId))) {
    const own = records.filter((r) => r.planId === planId);
    const states = (["gone", "repriced", "listed", "unchecked"] as const).map((s) => `${countOf(own, s)} ${s}`).join(", ");
    console.log(`${planId}: ${states} (after ${own[0]?.ageHours ?? "?"} h)`);
  }
}

export async function follow(store: RawStore, trade: PublicTrade = createPublicTrade(USER_AGENT)): Promise<void> {
  setMaxInlineWaitMs(MAX_WAIT_MS);
  const groups = watchList(store.captures());
  if (groups.size === 0) throw new Error(`nothing to follow: no captures in ${store.dir}`);
  const startedAt = new Date().toISOString();
  const records: FollowRecord[] = [];
  let stopped: string | null = null;
  try {
    for (const [searchId, watched] of groups) {
      for (let i = 0; i < watched.length; i += MAX_FETCH_IDS) {
        const chunk = watched.slice(i, i + MAX_FETCH_IDS);
        const answer = await askAgain(trade, chunk.map((w) => w.listing.id), searchId);
        records.push(...followRecords(chunk, answer, store.salt, Date.now()));
      }
    }
  } catch (e) {
    if (!mustStop(e)) throw e;
    stopped = e instanceof Error ? e.message : String(e);
    process.exitCode = 1;
  }
  const path = store.write(`follow-${startedAt.replace(/[:.]/g, "-")}.json`, { startedAt, caveat: GONE_CAVEAT, stopped, records });
  report(records);
  if (stopped != null) console.error(`STOPPED: ${stopped}`);
  console.log(`${GONE_CAVEAT}\nsaved ${path}`);
}
