import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { config } from "../../../../config/env";
import { craftPlan, craftPlans } from "../../../../core/craft/plans/servedPlans";
import type { CraftPlansFailure } from "../../../../lib/craftPlanContract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/craft/plans → every finished plan in CRAFT_PLANS_DIR, lightly. With `?plan=<file>` → that
 * one whole. Never runs the solver or asks the market.
 */
export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const file = new URL(request.url).searchParams.get("plan");
    if (file === null) return NextResponse.json(craftPlans(config.craftPlansDir));
    const plan = craftPlan(config.craftPlansDir, file);
    return plan ? NextResponse.json(plan) : NextResponse.json({ error: "no such plan" }, { status: 404 });
  } catch (e: unknown) {
    // the message can name a server path, so it goes to the log only
    console.error("[craft-plans] could not read the plans", e);
    const failure: CraftPlansFailure = { error: "the craft plans could not be read", configured: config.craftPlansDir !== "" };
    return NextResponse.json(failure, { status: 500 });
  }
}
