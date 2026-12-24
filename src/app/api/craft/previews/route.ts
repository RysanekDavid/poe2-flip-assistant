import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../auth/session";
import { recipePreviews } from "../../../../core/craftPreview/recipePreviews";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/craft/previews → each recipe's item through the craft. Apart from /api/craft/margins
 *  because it only changes with a deploy, while that route is polled every minute. */
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ previews: recipePreviews() });
}
