"use client";

import { useState, type FormEvent } from "react";
import { z } from "zod/v3";
import { assertOk, describeError } from "../../lib/clientWarn";
import { NEW_PATCH_NOTES_URL } from "../../lib/gameDataContract";
import { PASTE_TEXT_MAX_CHARS, pastePatchResponseSchema, type PastePatchRequest } from "../../lib/patchesContract";
import { Button } from "../ui/Button";

const ROUTE = "/api/patches/paste";
const FIELD = "w-full rounded-md border border-line bg-neutral-950 px-2.5 py-1.5 text-sm text-neutral-100 placeholder:text-neutral-500";

const rejectionSchema = z.object({ error: z.string() });

/** The route says why it refused (bad version, too many lines); show that, not just the status. */
async function readSaved(response: Response): Promise<unknown> {
  if (response.ok) return response.json();
  const rejection = rejectionSchema.safeParse(await response.json().catch(() => null));
  if (rejection.success) throw new Error(rejection.data.error);
  return assertOk(response, ROUTE).json();
}

function usePasteSubmit(onSaved: () => void) {
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const submit = (body: PastePatchRequest): void => {
    setState({ busy: true, error: null });
    fetch(ROUTE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(async (response) => {
        pastePatchResponseSchema.parse(await readSaved(response));
        setState({ busy: false, error: null });
        onSaved();
      })
      .catch((e: unknown) => {
        console.error("[patches] paste failed", e);
        setState({ busy: false, error: describeError(e) });
      });
  };
  return { ...state, submit };
}

/** Owner: paste the official notes; they are summarized and announced like a forum patch. */
export function PasteNotesForm({ onSaved }: { onSaved: () => void }) {
  const [version, setVersion] = useState("");
  const [link, setLink] = useState(NEW_PATCH_NOTES_URL);
  const [text, setText] = useState("");
  const [publishedOn, setPublishedOn] = useState("");
  const { busy, error, submit } = usePasteSubmit(onSaved);
  const send = (event: FormEvent): void => {
    event.preventDefault();
    submit({ version, link, text, publishedOn: publishedOn || undefined });
  };
  return (
    <form onSubmit={send} className="space-y-2 rounded-lg border border-line bg-surface/60 p-4">
      <div className="flex flex-wrap gap-2">
        <input aria-label="Patch version" placeholder="1.0.1" value={version} onChange={(e) => setVersion(e.target.value)} required className={`${FIELD} max-w-32`} />
        <input aria-label="Published on" title="Published on (empty = today)" type="date" value={publishedOn} onChange={(e) => setPublishedOn(e.target.value)} className={`${FIELD} max-w-44`} />
        <input aria-label="Official notes link" type="url" value={link} onChange={(e) => setLink(e.target.value)} required className={`${FIELD} min-w-64 flex-1`} />
      </div>
      <textarea
        aria-label="Patch notes text"
        placeholder="Paste the patch notes text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={PASTE_TEXT_MAX_CHARS}
        required
        rows={10}
        className={`${FIELD} resize-y font-mono text-xs`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={busy}>
          {busy ? "Saving…" : "Save notes"}
        </Button>
        {error && <span role="alert" className="text-xs text-amber-300">{error}</span>}
      </div>
    </form>
  );
}
