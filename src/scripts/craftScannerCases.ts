/* Craft-scanner cases for testCraftMargin: a missing or rejected POESESSID is visible, never
 * "temporary", and material prices need no scan. Offline: trade2 is stubbed at the transport. */
import axios from "axios";
import { TradeAuthError } from "../api/tradeErrors";
import { buildReport, type ScanContext } from "../core/craftMargin";
import { tryLeg } from "../core/craftLegPricing";
import { craftMarginRows } from "../core/craftMarginView";
import { RECIPES, SCANNED_RECIPES } from "../core/craftRecipes";
import { craftScannerStatus, CRED_REJECTED_ERROR, NO_OWNER_CRED_ERROR } from "../core/craftScanner";
import { buildStatIndex } from "../core/statResolver";
import { getDb } from "../db/database";
import { insertSnapshots } from "../db/marketQueries";
import { deleteHeartbeat, listHeartbeats, type HeartbeatRow } from "../db/heartbeatQueries";
import { scannerBlockedReason } from "../lib/craftScannerContract";
import { craftSweep, craftTick } from "../scheduler/craftLoop";

type Check = (name: string, cond: boolean, extra?: string) => void;

const CRED = { poesessid: "test-session" };
const forbidden = (): Promise<never> => Promise.reject(new TradeAuthError("post", "/search"));
const heartbeat = (name: string): HeartbeatRow | undefined => listHeartbeats().find((h) => h.name === name);
const status = (over: Partial<Parameters<typeof craftScannerStatus>[1]> = {}) =>
  craftScannerStatus(listHeartbeats(), { enabled: true, hasOwnerCred: true, intervalMin: 6, nowMs: Date.now(), ...over });
const clearHeartbeats = (): void => {
  deleteHeartbeat("craft-margin", "");
  deleteHeartbeat("craft-sweep", "");
};

async function noCredIsRecorded(ok: Check): Promise<void> {
  clearHeartbeats();
  let scans = 0;
  await craftTick(() => null, async () => ((scans += 1), null));
  await craftSweep(() => null, async () => ((scans += 1), []));
  ok("no cookie → no trade2 scan", scans === 0, String(scans));
  ok("no cookie → tick heartbeat names it", heartbeat("craft-margin")?.last_error === NO_OWNER_CRED_ERROR, heartbeat("craft-margin")?.last_error ?? "");
  ok("no cookie → sweep heartbeat names it", heartbeat("craft-sweep")?.last_error === NO_OWNER_CRED_ERROR);
  ok("status without a cookie → no-cred", status({ hasOwnerCred: false }).state === "no-cred");
  ok("a cookie saved since that tick → running again", status().state === "running");
  ok("disabled wins over everything", status({ enabled: false, hasOwnerCred: false }).state === "disabled");
}

/** The rate governor keeps its request log in the DB, so a run started within the search pace of the
 *  previous one waited locally instead of reaching the stubbed 403. */
function forgetEarlierRunsRequests(): void {
  const db = getDb();
  if (!/tmp-craft-test\.db$/.test(db.name)) throw new Error(`refusing to clear the trade request log of ${db.name}: not the craft test DB`);
  db.exec("DELETE FROM trade_rate_hits");
}

async function authFailureStopsTheScan(ok: Check): Promise<void> {
  forgetEarlierRunsRequests();
  const thrown = await tryLeg(forbidden).then(() => null, (e: unknown) => e);
  ok("403 is not classified as a temporary leg failure", thrown instanceof TradeAuthError);

  clearHeartbeats();
  await craftTick(() => CRED, forbidden);
  const error = heartbeat("craft-margin")?.last_error ?? "";
  ok("403 → heartbeat says the cookie was rejected", error.startsWith(CRED_REJECTED_ERROR), error);
  const s = status();
  ok("403 → status auth-failed with a reason", s.state === "auth-failed" && /403/.test(scannerBlockedReason(s) ?? ""), s.state);

  // the real engine: the first 403 aborts before the result leg and before anything is persisted
  const original = axios.request;
  let requests = 0;
  axios.request = (async () => {
    requests += 1;
    throw Object.assign(new Error("forbidden"), { response: { status: 403, headers: {} } });
  }) as unknown as typeof axios.request;
  try {
    const ctx: ScanContext = { idx: buildStatIndex([]), rates: { exaltPerDivine: 100, chaosPerDivine: 10 }, cred: CRED, currencyDiv: new Map(), attemptStats: new Map() };
    const failed = await buildReport({ ...SCANNED_RECIPES[0]!, materials: [] }, ctx, new Map()).then(() => null, (e: unknown) => e);
    ok("403 from trade2 → buildReport throws, so no stored report is overwritten", failed instanceof TradeAuthError);
    ok("403 → one request, the scan stops", requests === 1, String(requests));
  } finally {
    axios.request = original;
  }
}

function staleAndRecovery(ok: Check): void {
  const later = Date.now() + 3 * 60 * 60 * 1000;
  ok("a silent poller reads stale", status({ nowMs: later }).stale && scannerBlockedReason(status({ nowMs: later })) !== null);
  ok("a recent run is not stale", !status().stale);
}

function materialsNeedNoScan(ok: Check): void {
  const league = `scanner-test-${Date.now()}`;
  const recipe = RECIPES.find((r) => r.key === "bow_amanamu")!;
  insertSnapshots(
    league,
    recipe.materials.map((m) => ({ itemId: m.material.id, itemName: m.material.label, category: "Currency", baseValue: 0.5, volume: 1, icon: null, change7d: null, spark7d: null })),
  );
  const row = craftMarginRows(league).recipes.find((r) => r.key === recipe.key)!;
  ok("an unscanned sell recipe has no report", row.report === null && row.purpose === "sell");
  ok(
    "…but every material is priced from the exchange",
    row.liveMaterials.length === recipe.materials.length && row.liveMaterials.every((l) => l.unitDiv === 0.5 && l.source === "ninja"),
    JSON.stringify(row.liveMaterials.map((l) => l.unitDiv)),
  );
  // the craft test DB outlives the run; leftover rows would trip the material-id gate next time
  getDb().prepare("DELETE FROM price_snapshots WHERE league = ?").run(league);
}

/** EVs stored before a recipe lost its material count were computed against a floor: no trend from them. */
function uncountedShowsNoTrend(ok: Check): void {
  const league = `scanner-test-trend-${Date.now()}`;
  const add = getDb().prepare("INSERT INTO craft_margin_history (league, recipe_key, ev_div, margin_pct) VALUES (?, ?, 9, 90)");
  for (const key of ["gloves_projectile_plus2", "bow_amanamu"]) add.run(league, key);
  const trend = (key: string): number => craftMarginRows(league).recipes.find((r) => r.key === key)!.evHistory.length;
  ok("a recipe with an unknown material count shows no old EV trend, others keep theirs", trend("gloves_projectile_plus2") === 0 && trend("bow_amanamu") === 1);
  getDb().prepare("DELETE FROM craft_margin_history WHERE league = ?").run(league);
}

export async function runScannerCases(ok: Check): Promise<void> {
  await noCredIsRecorded(ok);
  await authFailureStopsTheScan(ok);
  staleAndRecovery(ok);
  materialsNeedNoScan(ok);
  uncountedShowsNoTrend(ok);
  clearHeartbeats();
}
