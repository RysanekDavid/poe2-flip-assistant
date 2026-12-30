import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { leagueForUser } from "../../../../core/leagueUsers";
import { cxRankGate } from "../../../../core/cx/cxItemMarkets";
import { loadCxRoutes, ROUTE_MIN_HELD } from "../../../../core/cx/cxRouteView";
import { latestSnapshots } from "../../../../db/marketQueries";
import { cxRoutesResponseSchema } from "../../../../lib/cxRoutesContract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/cx/routes?limit=30 → closed currency loops (e.g. Ex → item → Div → Ex) that paid at least
 * `minEdgePct` after the gold fees we know in at least ROUTE_MIN_HELD of the window's hours on GGG's
 * exchange, best median first.
 * `routes: []` with `newestHour: null` means no fresh exchange history is stored for the league.
 */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limit = Math.min(Number(new URL(req.url).searchParams.get("limit")) || 30, 200);
  const league = leagueForUser(user.id);
  const view = loadCxRoutes(league, latestSnapshots(league));
  const { minEdgePct, windowHours } = cxRankGate();
  const body = {
    league,
    minHeld: ROUTE_MIN_HELD,
    minEdgePct,
    windowHours,
    newestHour: view?.newestHour ?? null,
    routes: (view?.routes ?? []).slice(0, limit),
  };
  return NextResponse.json(cxRoutesResponseSchema.parse(body));
}
