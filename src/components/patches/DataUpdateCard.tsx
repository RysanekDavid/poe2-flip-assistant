"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { DataChange, DataUpdate } from "../../lib/gameDataContract";

type Row = DataUpdate["groups"][number]["changes"][number];
type ModChange = Extract<DataChange, { kind: "mod_changed" | "mod_added" | "mod_removed" }>;

const isMod = (change: DataChange): change is ModChange =>
  change.kind === "mod_changed" || change.kind === "mod_added" || change.kind === "mod_removed";

function UsedBy({ recipes }: { recipes: readonly string[] }) {
  if (recipes.length === 0) return null;
  return <span className="ml-2 text-xs text-amber-200">Used by: {recipes.join(", ")}</span>;
}

function ModLine({ change, recipes }: { change: ModChange; recipes: readonly string[] }) {
  return (
    <li title={`modifier level ${change.level}`}>
      {change.kind === "mod_added" && <span className="text-emerald-300">New: </span>}
      {change.kind === "mod_removed" && <span className="text-red-300">Removed: </span>}
      {change.label}
      {change.desecrated ? " (desecrated)" : ""}, tier {change.tier}:{" "}
      <span className="tabular-nums text-neutral-100">
        {change.kind === "mod_changed" ? `${change.from} → ${change.to}` : change.value}
      </span>
      <UsedBy recipes={recipes} />
    </li>
  );
}

function BaseLine({ change, recipes }: { change: Extract<DataChange, { kind: "base_changed" }>; recipes: readonly string[] }) {
  const lines = change.lines.map((line) => `${line.stat} ${line.from ?? "none"} → ${line.to ?? "none"}`);
  return (
    <li>
      <span className="text-neutral-100">{change.name}</span>: {lines.join("; ")}
      <UsedBy recipes={recipes} />
    </li>
  );
}

function namesOf(rows: readonly Row[], kind: "base_added" | "base_removed"): string {
  return rows.flatMap(({ change }) => (change.kind === kind ? [change.name] : [])).join(", ");
}

function Group({ itemClass, rows }: { itemClass: string; rows: readonly Row[] }) {
  const added = namesOf(rows, "base_added");
  const removed = namesOf(rows, "base_removed");
  return (
    <div>
      <h4 className="text-sm font-semibold text-neutral-100">{itemClass}</h4>
      <ul className="mt-1 space-y-0.5 text-sm text-neutral-300">
        {rows.map(({ change, recipes }, index) => {
          if (isMod(change)) return <ModLine key={index} change={change} recipes={recipes} />;
          return change.kind === "base_changed" ? <BaseLine key={index} change={change} recipes={recipes} /> : null;
        })}
        {added && <li><span className="text-emerald-300">New: </span>{added}</li>}
        {removed && <li><span className="text-red-300">Removed: </span>{removed}</li>}
      </ul>
    </div>
  );
}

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
          <span className="shrink-0 text-xs text-neutral-400">Game data</span>
          <span className="min-w-0 truncate text-base font-semibold text-neutral-100">Item data changes</span>
        </button>
        <span className="text-xs text-neutral-400" title={`Game data ${update.previousVersion} → ${update.version}`}>{date}</span>
      </header>
      {open && (
        <div id={bodyId} className="space-y-3">
          {update.groups.length === 0 && <p className="text-sm text-neutral-400">No item data changes.</p>}
          {update.groups.map((group) => (
            <Group key={group.itemClass} itemClass={group.itemClass} rows={group.changes} />
          ))}
        </div>
      )}
    </section>
  );
}
