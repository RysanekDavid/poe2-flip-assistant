import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { craftGuides } from "../../../../core/craftGuides";
import { getDefaultLeague } from "../../../../core/leagueState";
import { resolveRates } from "../../../../core/rates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/craft/guides → the listed recipes as guides, with today's material prices. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // one economy for the whole Craft tab: the same league as the materials panel
  const league = getDefaultLeague();
  return NextResponse.json({
    ...craftGuides(league),
    computedLeague: league,
    exaltPerDivine: resolveRates(league)?.rates.exaltPerDivine ?? null,
  });
}
