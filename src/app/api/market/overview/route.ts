import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { leagueForUser } from "../../../../core/leagueUsers";
import { loadMarketPrices } from "../../../../core/loadMarketPrices";
import { hasDayChanges, marketOverview } from "../../../../lib/marketOverview";
import { marketTodaySchema, type MarketToday } from "../../../../lib/marketTodayContract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/market/overview → today's rates, risers and fallers of the caller's league, for Home. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const league = leagueForUser(user.id);
  const prices = loadMarketPrices(league);
  const window = hasDayChanges(prices) ? "24h" : "7d";
  const { tiles, risers, fallers } = marketOverview(prices, window);
  const body: MarketToday = { league, window, tiles, risers, fallers };
  return NextResponse.json(marketTodaySchema.parse(body));
}
