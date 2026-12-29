import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { LISTED_RECIPES } from "../../../../core/craftRecipes";
import { loadCraftCatalog } from "../../../../core/tools/craftmoves/catalog";
import { listGameDataUpdates } from "../../../../db/gameDataQueries";
import { dataUpdatesResponseSchema } from "../../../../lib/gameDataContract";
import { withRecipes } from "../../../../sources/gameData/recipeTouch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A league sees a handful of data versions; this covers more than a year of them.
const LIMIT = 20;

/** GET /api/patches/data-updates → recorded item data changes, newest first. Shared by all users. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const bases = loadCraftCatalog().bases;
  const updates = listGameDataUpdates(LIMIT).map((update) =>
    withRecipes(update, LISTED_RECIPES, (name) => bases[name]?.itemClass ?? null));
  return NextResponse.json(dataUpdatesResponseSchema.parse({ updates }));
}
