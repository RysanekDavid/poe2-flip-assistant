import { storePastedPatch, PasteError } from "../sources/patchNotes/pasted";
import { PASTE_BODY_MAX_BYTES, pastePatchResponseSchema, pastePatchSchema } from "./patchesContract";
import type Database from "better-sqlite3";

/** POST /api/patches/paste without the session lookup, so the gate and validation are testable. */
export async function pastePatchResponse(
  role: "owner" | "member" | null,
  request: Request,
  db?: Database.Database,
): Promise<Response> {
  if (role === null) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (role !== "owner") return Response.json({ error: "owner only" }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > PASTE_BODY_MAX_BYTES) {
    return Response.json({ error: "request too large" }, { status: 413 });
  }
  const raw = await request.text();
  if (Buffer.byteLength(raw) > PASTE_BODY_MAX_BYTES) return Response.json({ error: "request too large" }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch (error: unknown) {
    if (!(error instanceof SyntaxError)) throw error;
    return Response.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = pastePatchSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "invalid request" }, { status: 400 });
  }
  try {
    return Response.json(pastePatchResponseSchema.parse(storePastedPatch(parsed.data, db)));
  } catch (error: unknown) {
    if (error instanceof PasteError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
