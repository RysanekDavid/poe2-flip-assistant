import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { getMaterialPrices } from "../../../../db/craftQueries";
import { getDefaultLeague } from "../../../../core/leagueState";
import { resolveRates } from "../../../../core/rates";
import { entityByExchangeId } from "../../../../core/entities/load";
import { ALL_MATERIALS } from "../../../../core/craftMaterials";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/craft/materials → curated craft materials joined to their latest ninja price. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  // Same league as the margin reports these materials feed: one Craft tab, one economy. Pricing
  // materials in the viewer's league next to margins from the default league mixed two markets.
  const league = getDefaultLeague();
  const prices = getMaterialPrices(league, ALL_MATERIALS.map((m) => m.id));
  const materials = ALL_MATERIALS.map((m) => {
    const p = prices.get(m.id);
    return {
      id: m.id,
      label: m.label,
      group: m.group,
      icon: p?.icon ?? entityByExchangeId(m.id)?.icon_url ?? null,
      priceDiv: p?.priceDiv ?? null,
      change7d: p?.change7d ?? null,
      spark7d: p?.spark7d ?? null,
      ageMin: p?.ageMin ?? null,
    };
  });

  const resolved = resolveRates(league);
  return NextResponse.json({
    computedLeague: league,
    materials,
    exaltPerDivine: resolved?.rates.exaltPerDivine ?? null,
    ratesSource: resolved?.source ?? null,
    ratesFetchedAt: resolved?.fetchedAt ?? null,
  });
}
