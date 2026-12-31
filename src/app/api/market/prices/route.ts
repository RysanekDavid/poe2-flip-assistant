import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { leagueForUser } from "../../../../core/leagueUsers";
import { loadMarketPrices } from "../../../../core/loadMarketPrices";
import { marketPricesResponseSchema } from "../../../../lib/marketPricesContract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/market/prices → every exchange item of the caller's league: value, 24-hour and 7-day change, volume.
 * Kept apart from /api/prices, whose shape the price chart reads. Parsed on the way out so a shape
 * drift fails here with the field name instead of as an empty table.
 */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(marketPricesResponseSchema.parse(loadMarketPrices(leagueForUser(user.id))));
}
