import { getCurrentUser } from "../../../../auth/session";
import { pastePatchResponse } from "../../../../lib/pastePatchResponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/patches/paste {version, link, text} (owner only; Origin is checked by the middleware) →
 * store pasted official notes. The poller then summarizes and announces them like a forum patch.
 */
export async function POST(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  return pastePatchResponse(user?.role ?? null, request);
}
