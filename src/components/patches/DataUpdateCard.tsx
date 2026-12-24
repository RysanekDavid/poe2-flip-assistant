"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { DataUpdate } from "../../lib/gameDataContract";
import { DataChangeGroups } from "./DataChanges";

/** A version whose item data changed but whose patch notes are not stored yet. */
export function DataUpdateCard({ update, defaultOpen }: { update: DataUpdate; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const date = new Date(update.publishedOn).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return (
    <section className="rounded-lg border border-line bg-surface/60 p-4">
      <header className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 ${open ? "mb-3" : ""}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={() => setOpen((o) => !o)}
          className="flex min-w-[min(100%,18rem)] flex-1 items-center gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform ${open ? "" : "-rotate-90"}`} />
          <span className="shrink-0 rounded-md border border-line px-2 py-0.5 font-mono text-sm text-neutral-300">{update.patch}</span>
          <span className="min-w-0 truncate text-base font-semibold text-neutral-100">Item data changes (patch notes not stored yet)</span>
        </button>
        <span className="text-xs text-neutral-400" title={`Game data ${update.previousVersion} → ${update.version}`}>{date}</span>
      </header>
      {open && (
        <div id={bodyId}>
          <DataChangeGroups update={update} />
        </div>
      )}
    </section>
  );
}
