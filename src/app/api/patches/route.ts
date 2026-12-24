import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../auth/session";
import { mirrorPages } from "../../../db/patchMirrorQueries";
import { listPatches, patchBodyTexts } from "../../../db/patchSummaryQueries";
import { patchesQuerySchema, patchesResponseSchema, type PatchesResponse } from "../../../lib/patchesContract";
import { toPatchCards } from "../../../lib/patchesView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/patches?limit=1..50&before=<card key> → one card per patch version, newest version
 * first, each row with its AI summary state. Bodies are left out (they can be 100k+ characters);
 * the detail route serves one on demand. Shared data: every signed-in user sees the same cards.
 */
export async function GET(request: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const query = patchesQuerySchema.safeParse({
    limit: params.get("limit") ?? undefined,
    before: params.get("before") ?? undefined,
  });
  if (!query.success) return NextResponse.json({ error: "invalid query" }, { status: 400 });
  const isOwner = user.role === "owner";
  const page = toPatchCards(
    { rows: listPatches(), bodyTexts: (ids) => patchBodyTexts(ids), mirrors: mirrorPages() },
    { limit: query.data.limit, before: query.data.before ?? null },
    isOwner,
  );
  if (!page) return NextResponse.json({ error: "unknown page cursor" }, { status: 400 });
  const body: PatchesResponse = { ...page, canResummarize: isOwner };
  // Outgoing contract check: a malformed row fails this request loudly instead of the UI later.
  return NextResponse.json(patchesResponseSchema.parse(body));
}
