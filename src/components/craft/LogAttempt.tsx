"use client";

import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { PNL_CHANGED_EVENT } from "../CraftPnlPanel";

/** Logging a craft the player actually did: every number is theirs, none is filled in for them. */

export type AttemptResult = "open" | "hit" | "brick";

export interface AttemptEntry {
  /** Set when the attempt is already logged and only its result is missing. */
  attemptId: number | null;
  recipeKey: string;
  base: string;
  mats: string;
  sold: string;
  result: AttemptResult;
}

const amount = (text: string): number | null => {
  if (text.trim() === "") return null;
  const n = Number(text.trim().replace(",", "."));
  if (!Number.isFinite(n) || n < 0) throw new Error(`"${text}" is not an amount in Divine`);
  return n;
};

async function send(method: "POST" | "PATCH", body: unknown): Promise<{ id?: number }> {
  const res = await fetch("/api/craft/attempts", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json()) as { id?: number; error?: string };
  if (!res.ok || data.error) throw new Error(data.error ?? `attempt ${method} failed (${res.status})`);
  return data;
}

/** Write the attempt (and its result); rejects with the reason the player has to fix. */
export async function saveAttempt(entry: AttemptEntry): Promise<void> {
  const soldDiv = amount(entry.sold);
  const { attemptId, result: outcome } = entry;
  if (outcome === "open" && soldDiv != null) throw new Error("an open attempt has no sale yet: press hit or brick to record the price, or clear it");
  if (attemptId == null) {
    const baseCostDiv = amount(entry.base);
    const matsCostDiv = amount(entry.mats);
    if (baseCostDiv == null || matsCostDiv == null) throw new Error("enter what you paid for the base and the materials (0 is allowed)");
    // one request: two would leave a half-saved attempt behind that the retry then logs again
    const created = await send("POST", { recipeKey: entry.recipeKey, baseCostDiv, matsCostDiv, outcome, soldDiv });
    if (created.id == null) throw new Error("the server returned no attempt id");
  } else {
    if (outcome === "open") throw new Error("this attempt is already logged as open");
    await send("PATCH", { id: attemptId, outcome, soldDiv });
  }
  window.dispatchEvent(new Event(PNL_CHANGED_EVENT));
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-neutral-300">
      {label}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode="decimal"
        className="w-36 rounded border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-right text-sm tabular-nums text-neutral-100"
      />
    </label>
  );
}

const RESULT_BUTTON: Record<AttemptResult, { label: string; className: string }> = {
  hit: { label: "hit", className: "bg-emerald-700 font-semibold text-white hover:bg-emerald-600" },
  brick: { label: "brick", className: "border border-red-900/60 text-red-300 hover:bg-red-950/40" },
  open: { label: "keep open", className: "border border-neutral-600 text-neutral-200 hover:bg-neutral-800" },
};

interface FormProps {
  recipeKey: string;
  attemptId: number | null;
  onSaved: () => void;
}

export function AttemptForm({ recipeKey, attemptId, onSaved }: FormProps) {
  const [values, setValues] = useState({ base: "", mats: "", sold: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof values) => (v: string): void => setValues((s) => ({ ...s, [key]: v }));
  const results: AttemptResult[] = attemptId == null ? ["hit", "brick", "open"] : ["hit", "brick"];
  const save = (result: AttemptResult): void => {
    setSaving(true);
    setError(null);
    saveAttempt({ attemptId, recipeKey, ...values, result })
      .then(onSaved)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setSaving(false));
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        {attemptId == null && <Field label="base paid (div)" value={values.base} onChange={set("base")} />}
        {attemptId == null && <Field label="materials paid (div)" value={values.mats} onChange={set("mats")} />}
        <Field label="sold for (div), if sold" value={values.sold} onChange={set("sold")} />
        {results.map((result) => (
          <button key={result} type="button" disabled={saving} onClick={() => save(result)} className={`rounded-md px-3 py-1.5 text-sm ${RESULT_BUTTON[result].className}`}>
            {RESULT_BUTTON[result].label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-amber-300">⚠ {error}</p>}
    </div>
  );
}

/** The card's own "log attempt", for a craft done without walking the guide. */
export function LogAttempt({ recipeKey }: { recipeKey: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <div className="space-y-2 text-xs">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setSaved(false);
        }}
        className="inline-flex items-center gap-1 rounded border border-neutral-700 px-2 py-1 text-neutral-300 hover:bg-neutral-800"
      >
        <NotebookPen aria-hidden className="h-3.5 w-3.5" /> log attempt
      </button>
      {saved && <p className="text-emerald-400">logged — it is in your craft log below</p>}
      {open && (
        <AttemptForm
          recipeKey={recipeKey}
          attemptId={null}
          onSaved={() => {
            setOpen(false);
            setSaved(true);
          }}
        />
      )}
    </div>
  );
}
