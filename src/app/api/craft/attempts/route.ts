import { NextResponse } from "next/server";
import { z } from "zod/v3";
import { getCurrentUser } from "../../../../auth/session";
import {
  addCraftAttempt,
  closeCraftAttempt,
  deleteCraftAttempt,
  listCraftAttempts,
  craftPnlByRecipe,
  getCraftMargins,
} from "../../../../db/craftQueries";
import { LISTED_RECIPES, RECIPES } from "../../../../core/craftRecipes";
import { parseStoredReport } from "../../../../core/craftReports";
import { getDefaultLeague } from "../../../../core/leagueState";
import { resolveRates } from "../../../../core/rates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RECIPE_KEYS = LISTED_RECIPES.map((r) => r.key) as [string, ...string[]];
const divAmount = z.number().finite().nonnegative().max(1_000_000);
const attemptId = z.number().int().positive();

/** The attempt and, when it is already over, its result in one write: a retry cannot log it twice. */
const PostBody = z
  .object({
    recipeKey: z.enum(RECIPE_KEYS),
    baseCostDiv: divAmount,
    matsCostDiv: divAmount,
    note: z.string().max(500).nullish(),
    outcome: z.enum(["open", "hit", "brick"]).optional(),
    soldDiv: divAmount.nullish(),
  })
  .refine((b) => b.soldDiv == null || (b.outcome != null && b.outcome !== "open"), {
    message: "a sale price needs a hit or brick result",
    path: ["soldDiv"],
  });
const PatchBody = z.object({
  id: attemptId,
  outcome: z.enum(["hit", "brick"]),
  soldDiv: divAmount.nullish(),
});
const DeleteBody = z.object({ id: attemptId });

/** Parse a JSON body against a schema; a malformed body is a 400, never a silent default. */
async function parseBody<T>(req: Request, schema: z.ZodType<T>): Promise<{ data: T } | { error: Response }> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { error: NextResponse.json({ error: "body must be JSON" }, { status: 400 }) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
    return { error: NextResponse.json({ error: msg }, { status: 400 }) };
  }
  return { data: parsed.data };
}

/** Recipe hero art (the crafted item) from the stored scan reports, for the attempt rows. */
function recipeIcons(league: string): Record<string, string> {
  const icons: Record<string, string> = {};
  for (const row of getCraftMargins(league)) {
    const report = parseStoredReport(row.recipe_key, row.report_json);
    const icon = report?.result?.icon ?? report?.base?.icon ?? null;
    if (icon) icons[row.recipe_key] = icon;
  }
  return icons;
}

/** GET /api/craft/attempts → the caller's attempt log + per-recipe P&L aggregates. Labels cover every
 *  recipe ever defined, so attempts on a withdrawn one stay readable. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // Stored art and rates are those of the app default league.
  const league = getDefaultLeague();
  return NextResponse.json({
    attempts: listCraftAttempts(user.id),
    byRecipe: craftPnlByRecipe(user.id),
    labels: Object.fromEntries(RECIPES.map((r) => [r.key, r.label])),
    icons: recipeIcons(league),
    computedLeague: league,
    exaltPerDivine: resolveRates(league)?.rates.exaltPerDivine ?? null,
    // Tabs opened before the deploy read `hitRates[recipeKey]` unguarded and would crash without it.
    // Kept for one release only; M1 removes it.
    hitRates: {},
  });
}

/** POST /api/craft/attempts → log a new attempt at the costs the player paid. Nothing is prefilled. */
export async function POST(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await parseBody(req, PostBody);
  if ("error" in body) return body.error;
  const id = addCraftAttempt(user.id, body.data);
  return NextResponse.json({ id });
}

/** PATCH /api/craft/attempts → close an attempt (outcome hit/brick + realized sale in Div). */
export async function PATCH(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await parseBody(req, PatchBody);
  if ("error" in body) return body.error;
  closeCraftAttempt(user.id, body.data.id, body.data.outcome, body.data.soldDiv ?? null);
  return NextResponse.json({ ok: true });
}

/** DELETE /api/craft/attempts → remove a logged attempt. */
export async function DELETE(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await parseBody(req, DeleteBody);
  if ("error" in body) return body.error;
  deleteCraftAttempt(user.id, body.data.id);
  return NextResponse.json({ ok: true });
}
