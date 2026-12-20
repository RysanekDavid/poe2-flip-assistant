import cron from "node-cron";
import type { TradeCred } from "../api/tradeClient";
import { TradeAuthError } from "../api/tradeErrors";
import { config } from "../config/env";
import { refreshStalestRecipe, refreshAllRecipes } from "../core/craftMargin";
import { SCANNED_RECIPES } from "../core/craftRecipes";
import { CRED_REJECTED_ERROR, NO_OWNER_CRED_ERROR } from "../core/craftScanner";
import { withHeartbeat } from "../core/heartbeat";
import { consumeCraftRefresh } from "../db/craftQueries";

/**
 * The craft-margin engine's schedule: ranks curated recipes by live EV/attempt. Shared market scan
 * under the owner's cred (like autosnipe); ONE recipe per tick (the stalest) so ≤3 searches + 8
 * fetches is the whole per-tick cost through the shared trade2 limiter.
 */

export type CredGetter = () => TradeCred | null;

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Run a scan under the cookie as it is NOW, naming the two states only the owner can fix. */
async function withOwnerCred<T>(getCred: CredGetter, scan: (cred: TradeCred) => Promise<T>): Promise<T> {
  const cred = getCred();
  if (!cred) throw new Error(NO_OWNER_CRED_ERROR);
  try {
    return await scan(cred);
  } catch (e: unknown) {
    if (e instanceof TradeAuthError) throw new Error(`${CRED_REJECTED_ERROR}: ${e.message}`, { cause: e });
    throw e;
  }
}

/** One tick. Never rejects: the heartbeat carries the failure and the schedule goes on. */
export async function craftTick(getCred: CredGetter, scan: typeof refreshStalestRecipe = refreshStalestRecipe): Promise<void> {
  try {
    const r = await withHeartbeat("craft-margin", "", () => withOwnerCred(getCred, scan), {
      problem: (res) => (res?.kept ? `${res.key}: kept previous report — ${res.error}` : null),
    });
    if (!r) return;
    if (r.kept) console.warn(`[craft-margin] ${r.key}: transient failure, kept previous report — ${r.error}`);
    else console.log(`[craft-margin] ${r.key}: ${r.report.status} · EV ${r.report.evDiv.toFixed(1)} div · ${r.report.marginPct.toFixed(0)}%`);
  } catch (e: unknown) {
    console.error("[craft-margin] refresh failed:", errText(e));
  }
}

/** A manual "refresh all". Never rejects, like craftTick. */
export async function craftSweep(getCred: CredGetter, scan: typeof refreshAllRecipes = refreshAllRecipes): Promise<void> {
  console.log("[craft-margin] manual refresh dequeued — refreshing all recipes");
  try {
    const rs = await withHeartbeat("craft-sweep", "", () => withOwnerCred(getCred, scan), {
      problem: (all) => (all.length > 0 && all.every((r) => r.kept) ? "every recipe kept its previous report" : null),
    });
    console.log(`[craft-margin] manual refresh done — ${rs.length} recipe(s), ${rs.filter((r) => r.kept).length} kept previous after a transient failure`);
  } catch (e: unknown) {
    console.error("[craft-margin] manual refresh failed:", errText(e));
  }
}

/**
 * Always scheduled while enabled: the cookie may be saved or replaced after the poller starts, so
 * it is read per scan and its absence is recorded rather than switching the engine off for good.
 */
export function startCraftMargin(getCred: CredGetter): void {
  if (!config.craftMargin.enabled) return;
  console.log(`[craft-margin] refreshing 1/${SCANNED_RECIPES.length} recipes (stalest) every ${config.craftMargin.intervalMin}m`);
  // One craft scan at a time: the tick skips while a manual sweep runs, and a queued manual
  // sweep waits for the tick (its flag stays set until consumed), so no recipe is scanned twice.
  let refreshing = false;
  const exclusive = (run: () => Promise<void>): void => {
    refreshing = true;
    // craftTick/craftSweep catch their own errors today; this catch keeps a future throw from
    // becoming an unhandled rejection that takes the whole poller down.
    run()
      .catch((e: unknown) => console.error("[craft-margin] run failed:", errText(e)))
      .finally(() => {
        refreshing = false;
      });
  };
  cron.schedule(`*/${config.craftMargin.intervalMin} * * * *`, () => {
    if (refreshing) return;
    exclusive(() => craftTick(getCred));
  });

  // Manual "refresh all" from the web POST is a flag, not an inline call — the web process shares
  // this account+IP's rate budget, so we consume the flag here and run the sweep on THIS limiter.
  setInterval(() => {
    if (refreshing || !consumeCraftRefresh()) return;
    exclusive(() => craftSweep(getCred));
  }, 20_000);
}
