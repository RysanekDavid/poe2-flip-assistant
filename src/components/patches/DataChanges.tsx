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

/** Old → new values of one game data update, grouped by item class. */
export function DataChangeGroups({ update }: { update: DataUpdate }) {
  return (
    <div className="space-y-3">
      {update.groups.length === 0 && <p className="text-sm text-neutral-400">No item data changes.</p>}
      {update.groups.map((group) => (
        <Group key={group.itemClass} itemClass={group.itemClass} rows={group.changes} />
      ))}
    </div>
  );
}

/** The same values as a collapsed section inside a version card. */
export function DataChangesSection({ update }: { update: DataUpdate }) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const count = update.groups.reduce((n, group) => n + group.changes.length, 0);
  return (
    <div className="border-t border-line pt-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={open ? bodyId : undefined} className="flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-200">
        <ChevronDown aria-hidden className={`h-3.5 w-3.5 transition-transform ${open ? "" : "-rotate-90"}`} />
        <span title={`Game data ${update.previousVersion} → ${update.version}; items only, not skill balance`}>
          Item data changes ({count})
        </span>
      </button>
      {open && (
        <div id={bodyId} className="mt-2">
          <DataChangeGroups update={update} />
        </div>
      )}
    </div>
  );
}
