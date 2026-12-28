import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { credForUser } from "../../../../auth/credForUser";
import { requestCraftRefresh } from "../../../../db/craftQueries";
import { listHeartbeats } from "../../../../db/heartbeatQueries";
import { getDefaultLeague } from "../../../../core/leagueState";
import { resolveRates } from "../../../../core/rates";
import { craftMarginRows } from "../../../../core/craftMarginView";
import { CRAFT_SCAN_OWNER, craftScannerStatus } from "../../../../core/craftScanner";
import { rankCandidates } from "../../../../core/craftRank";
import { scannerBlockedReason, type CraftScanner } from "../../../../lib/craftScannerContract";
import { config } from "../../../../config/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function scannerNow(): CraftScanner {
  return craftScannerStatus(listHeartbeats(), {
    enabled: config.craftMargin.enabled,
    hasOwnerCred: credForUser(CRAFT_SCAN_OWNER) != null,
    intervalMin: config.craftMargin.intervalMin,
    nowMs: Date.now(),
  });
}

/** GET /api/craft/margins → stored reports + static recipe meta + EV-history sparkline + the
 *  confidence gate that decides whether a report may drive a top pick / alert, the recipe keys
 *  split into pick / near-miss / unpriced tiers (craftRank) so every panel ranks alike, and why
 *  the scanner is not pricing when it isn't. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Craft margins are scanned by the poller under ONE shared POESESSID, so they exist for the
  // app default league only. A user viewing another league still sees them, labelled with the
  // league they were computed for rather than silently reattributed to theirs.
  const league = getDefaultLeague();
  const { recipes, audit, icons, hot } = craftMarginRows(league);

  // a craft-to-use recipe is never scanned, so it has no tier: it is not "unpriced", it has no price
  const tiers = rankCandidates(recipes.filter((r) => r.purpose === "sell"));
  const keys = (xs: ReadonlyArray<{ key: string }>): string[] => xs.map((x) => x.key);
  const resolved = resolveRates(league);
  return NextResponse.json({
    enabled: config.craftMargin.enabled,
    computedLeague: league,
    intervalMin: config.craftMargin.intervalMin,
    canRefresh: user.role === "owner",
    scanner: scannerNow(),
    exaltPerDivine: resolved?.rates.exaltPerDivine ?? null,
    chaosPerDivine: resolved?.rates.chaosPerDivine ?? null,
    ratesSource: resolved?.source ?? null,
    ratesFetchedAt: resolved?.fetchedAt ?? null,
    icons,
    audit,
    hot,
    recipes,
    rank: { picks: keys(tiers.picks), nearMisses: keys(tiers.nearMisses), unpriced: keys(tiers.unpriced) },
  });
}

/**
 * POST /api/craft/margins → QUEUE a full refresh (owner only). The web process must not call
 * trade2 itself — it shares the account+IP rate budget with the poller's autosnipe traffic,
 * so an inline sweep here would 429 the poller. Instead we set a flag the poller consumes
 * within ~20s under its own limiter. Refused (409) while the scanner could not act on it.
 */
export async function POST(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (user.role !== "owner") return NextResponse.json({ error: "owner only" }, { status: 403 });
  const blocked = scannerBlockedReason(scannerNow());
  if (blocked) return NextResponse.json({ error: blocked }, { status: 409 });
  requestCraftRefresh();
  return NextResponse.json({ queued: true }, { status: 202 });
}
