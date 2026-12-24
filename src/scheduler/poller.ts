import cron from "node-cron";
import { config } from "../config/env";
import { pruneStaleRecipeReports } from "../db/craftQueries";
import { credForUser } from "../auth/credForUser";
import { POLLER_MAX_INLINE_WAIT_MS, setMaxInlineWaitMs, type TradeCred } from "../api/tradeClient";
import { runCycle } from "./marketCycle";
import { runAutoSnipe, drainScanRequests } from "./tradeScans";
import { SNIPE_PROFILES } from "../core/snipeProfiles";
import { SCANNED_RECIPES } from "../core/craftRecipes";
import { CRAFT_SCAN_OWNER } from "../core/craftScanner";
import { startCraftMargin } from "./craftLoop";
import { withHeartbeat } from "../core/heartbeat";
import { startPatchNotesWatcher } from "../sources/patchNotes/watcher";
import { startGameDataWatcher } from "../sources/gameData/watcher";
import { startPoe2dbWatcher } from "../sources/patchNotes/poe2db/watcher";
import { startLeagueWatcher } from "./leagueWatcher";
import { getPolledLeagues } from "../core/leagueUsers";
import { balanceProblem, snapshotBalancesAll } from "./balanceLoop";
import { startScoutValues } from "./scoutValuesLoop";
import { startUniqueTradeValues } from "./uniqueTradeLoop";
import { startNotifyDrainer } from "../core/notify/drainer";
import { getUserById } from "../db/userQueries";
import { runSnipeOutcomeChecks, snipeOutcomesProblem } from "../core/snipeOutcomes/run";
import { SNIPE_OUTCOMES_INTERVAL_MIN } from "../core/subsystems";

const OWNER_ID = CRAFT_SCAN_OWNER.id; // seeded owner; the autosnipe, craft-margin and unique-trade scans run under the owner's cred

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function start(): void {
  console.log(`poller starting — cron "*/${config.pollIntervalMin} * * * *", leagues "${getPolledLeagues().join(", ")}"`);
  // background scans may sit out the shared trade2 pace inline; web requests fail fast instead
  setMaxInlineWaitMs(POLLER_MAX_INLINE_WAIT_MS);
  startPatchNotesWatcher();
  startPoe2dbWatcher();
  startGameDataWatcher();
  startLeagueWatcher();
  startMarketCycle();

  // The owner's cred (stored or .env) backs the shared auto-snipe market scan.
  const ownerCred = credForUser({ id: OWNER_ID, role: "owner" });

  // Drop stored reports/history for recipes that are no longer scanned (removed/renamed keys, or a
  // recipe turned craft-to-use, whose old margin must not linger).
  pruneStaleRecipeReports(SCANNED_RECIPES.map((r) => r.key));

  startTradeScans();
  startAutoSnipe(ownerCred);
  startSnipeOutcomes(ownerCred);
  // resolves the cookie per scan, so one saved after boot starts pricing without a restart
  startCraftMargin(() => credForUser(CRAFT_SCAN_OWNER));
  startBalanceLoop();
  startScoutValues(); // poe2scout unique + lineage-gem prices for every polled league
  // trade2 prices for the boss uniques scout leaves at 0 or unlisted: shared scan, owner's cookie
  startUniqueTradeValues(() => ({ id: OWNER_ID, cred: credForUser({ id: OWNER_ID, role: "owner" }) }));
  startNotifyDrainer(); // Discord deliveries queued by the alerts trigger (core/notify)
}

function startMarketCycle(): void {
  // In-flight guard: a cold sweep of all ninja categories can exceed the 5-min cron interval
  // (13 categories × rate-limited fetch), so a new tick must not stack on an unfinished one.
  let cycleRunning = false;
  const safeRunCycle = (reason: string): void => {
    if (cycleRunning) {
      console.warn(`[poll] ${reason} skipped — previous cycle still running`);
      return;
    }
    cycleRunning = true;
    runCycle()
      .catch((e) => console.error(`[poll] ${reason} failed:`, errText(e)))
      .finally(() => {
        cycleRunning = false;
      });
  };

  // Run once immediately so the dashboard has data without waiting a full interval.
  safeRunCycle("initial cycle");
  cron.schedule(`*/${config.pollIntervalMin} * * * *`, () => safeRunCycle("cycle"));
}

function startTradeScans(): void {
  // Manual scans from the web are queued in the DB and run HERE, on this process's limiter.
  setInterval(() => {
    const ownerCredNow = (): TradeCred | null => credForUser({ id: OWNER_ID, role: "owner" });
    // per-user reprice checks run under that user's own cookie, resolved per request
    const credFor = (userId: number): TradeCred | null => {
      const user = getUserById(userId);
      if (!user) throw new Error(`reprice requested for unknown user ${userId}`);
      return credForUser(user);
    };
    withHeartbeat("scan-drain", "", () => drainScanRequests(ownerCredNow, credFor), {
      problem: (errors) => (errors.length > 0 ? errors.join("; ") : null),
    }).catch((e) => console.error("[scan-drain] failed:", errText(e)));
  }, 20_000);
}

function startAutoSnipe(ownerCred: TradeCred | null): void {
  // Autonomous rare-snipe scanner — OFF unless AUTOSNIPE_ENABLED=true. Rotates the built-in
  // valuable archetypes, values each from its own search, alerts EVERY user on underpriced
  // listings. Shared market scan → runs once under the owner's cred (per-user would multiply
  // the per-IP rate budget by the user count for the same public listings).
  if (config.autoSnipe.enabled && ownerCred) {
    const asExpr = `*/${config.autoSnipe.intervalMin} * * * *`;
    console.log(`[autosnipe] ${config.autoSnipe.archetypesPerScan}/${SNIPE_PROFILES.length} archetypes per scan every ${config.autoSnipe.intervalMin}m`);
    cron.schedule(asExpr, () => runAutoSnipe("cron", ownerCred));
  } else if (config.autoSnipe.enabled) {
    console.warn("[autosnipe] AUTOSNIPE_ENABLED=true but owner POESESSID missing — scanner stays off");
  }
}

function startSnipeOutcomes(ownerCred: TradeCred | null): void {
  // Re-checks what autosnipe alerted (~2 h and ~24 h later) — only meaningful while it alerts.
  if (!config.snipeOutcomes.enabled || !config.autoSnipe.enabled) return;
  if (!ownerCred) {
    console.warn("[snipe-outcomes] enabled but owner POESESSID missing — checker stays off");
    return;
  }
  console.log(`[snipe-outcomes] re-checking alerted snipes every ${SNIPE_OUTCOMES_INTERVAL_MIN}m (≤${config.snipeOutcomes.maxFetchesPerRun} fetches per run)`);
  let checking = false;
  cron.schedule(`*/${SNIPE_OUTCOMES_INTERVAL_MIN} * * * *`, () => {
    if (checking) {
      console.warn("[snipe-outcomes] run skipped — previous run still going");
      return;
    }
    checking = true;
    // resolved per run: the owner may have replaced (or removed) the cookie since the poller started
    const run = () => {
      const cred = credForUser({ id: OWNER_ID, role: "owner" });
      if (!cred) throw new Error("owner has no POESESSID stored — cannot re-check snipes");
      return runSnipeOutcomeChecks(cred);
    };
    withHeartbeat("snipe-outcomes", "", run, { problem: snipeOutcomesProblem })
      .then((r) => console.log(`[snipe-outcomes] ${r.gone} gone, ${r.listed} listed, ${r.errors} error, ${r.retries} retry, ${r.deferred} deferred · ${r.meter.fetch} fetches, ${r.meter.search} searches · fetch method ${r.fetchMethod}`))
      .catch((e) => console.error("[snipe-outcomes] run failed:", errText(e)))
      .finally(() => {
        checking = false;
      });
  });
}

function startBalanceLoop(): void {
  // Auto net-worth snapshot per user from their own public tabs. Off unless BALANCE_INTERVAL_MIN
  // > 0; each user needs a stored POESESSID + account name (set in Settings) to be read.
  if (config.balanceIntervalMin <= 0) return;
  console.log(`[balance] auto-read every ${config.balanceIntervalMin}m (per-user public tabs via trade)`);
  let reading = false;
  const run = (): void => {
    if (reading) {
      console.warn("[balance] auto-read skipped — previous read still running");
      return;
    }
    reading = true;
    withHeartbeat("balance", "", () => snapshotBalancesAll(), { problem: balanceProblem })
      .then((r) => console.log(`[balance] ${r.league}: ${r.read} read, ${r.skipped} not connected, ${r.failed.length} failed`))
      .catch((e) => console.error("[balance] auto-read failed:", errText(e)))
      .finally(() => {
        reading = false;
      });
  };
  cron.schedule(`*/${config.balanceIntervalMin} * * * *`, run);
  run(); // one immediately so the curve starts without waiting
}

// Only auto-start when run as the entrypoint (not when imported by an API route).
if (process.argv[1] && process.argv[1].includes("poller")) {
  start();
}
