"use client";

/** A craft left half-way on a recipe that has since left the list: say so, its card is gone. */
export function WithdrawnSessionNotice({ label, logged, onDismiss }: { label: string; logged: boolean; onDismiss: () => void }) {
  return (
    <div role="status" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-amber-400/40 bg-amber-950/20 px-3 py-2 text-sm text-amber-200">
      <p className="min-w-0 flex-1">
        Your saved craft session was on &ldquo;{label}&rdquo;. That recipe has been withdrawn, so it has no guide any more.{" "}
        {logged ? "Your attempt is still open: close it in the craft log below." : "No attempt was logged for it."}
      </p>
      <button type="button" onClick={onDismiss} className="rounded border border-amber-400/40 px-2 py-1 text-xs hover:bg-amber-400/10">
        dismiss
      </button>
    </div>
  );
}
