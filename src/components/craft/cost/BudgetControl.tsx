"use client";

import { useEffect, useId, useState } from "react";
import { Wallet } from "lucide-react";
import { BUDGET_UNITS, type BudgetUnit } from "../../../lib/craftBudget";
import { CURRENCY_ART } from "../../../lib/currencyArt";
import type { CraftBudget } from "./useCraftBudget";

const UNIT_LABEL: Record<BudgetUnit, string> = { div: "Divine Orb", chaos: "Chaos Orb" };

/** The number can be cleared and retyped: only a readable value is committed. */
function AmountInput({ id, budget }: { id: string; budget: CraftBudget }) {
  const shown = budget.amount == null ? "" : String(budget.amount);
  const [draft, setDraft] = useState(shown);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing) setDraft(shown);
  }, [shown, editing]);
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      min={0}
      step="any"
      value={draft}
      placeholder="any"
      onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value.trim() === "") budget.setAmount(null);
        else if (Number.isFinite(n) && n >= 0) budget.setAmount(n);
      }}
      className="h-8 w-20 rounded-md border border-line bg-neutral-950 px-2 text-sm tabular-nums text-neutral-100 placeholder:text-neutral-500"
    />
  );
}

function UnitSwitch({ budget }: { budget: CraftBudget }) {
  return (
    <span role="group" aria-label="budget currency" className="inline-flex gap-1">
      {BUDGET_UNITS.map((unit) => (
        <button
          key={unit}
          type="button"
          aria-pressed={unit === budget.unit}
          aria-label={UNIT_LABEL[unit]}
          title={UNIT_LABEL[unit]}
          onClick={() => budget.setUnit(unit)}
          className={`flex h-8 w-9 items-center justify-center rounded-md border ${
            unit === budget.unit ? "border-amber-400/70 bg-amber-400/10" : "border-line opacity-70 hover:opacity-100"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- poecdn currency art */}
          <img src={unit === "div" ? CURRENCY_ART.div : CURRENCY_ART.chaos} alt="" className="h-5 w-5 object-contain" />
        </button>
      ))}
    </span>
  );
}

/** What is wrong with the number as it stands, if anything. */
function warningText({ rateMissing, unconverted, amount, unit }: CraftBudget): string | null {
  if (unconverted && amount != null) {
    return rateMissing
      ? `no Chaos rate: ${amount} was not converted and no budget applies — switch back to Divine`
      : `not converted (no Chaos rate): it now means ${amount} ${unit === "div" ? "Divine" : "Chaos"}`;
  }
  return rateMissing ? "no Chaos rate yet — switch to Divine" : null;
}

function SourceNote({ budget }: { budget: CraftBudget }) {
  const warning = warningText(budget);
  if (warning) return <span role="status" className="text-xs text-amber-300">{warning}</span>;
  if (budget.source === "net-worth") {
    return (
      <span className="cursor-help text-xs text-neutral-400" title={`${budget.sharePct}% of your last stash read — type a number to set your own`}>
        {budget.sharePct}% of net worth
      </span>
    );
  }
  if (!budget.resetToNetWorth) return null;
  return (
    <button type="button" onClick={budget.resetToNetWorth} className="text-xs text-neutral-400 underline decoration-dotted underline-offset-2 hover:text-neutral-100">
      use net worth
    </button>
  );
}

/** Budget for one try. `filter` adds the "only what I can afford" tick where a list can hide rows. */
export function BudgetControl({ budget, filter = false }: { budget: CraftBudget; filter?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <label htmlFor={id} className="inline-flex items-center gap-1.5 text-sm text-neutral-300" title="compared with one try: base plus materials in whole orbs">
        <Wallet aria-hidden className="h-4 w-4 text-neutral-400" />
        Budget
      </label>
      <span className="inline-flex items-center gap-1.5">
        <AmountInput id={id} budget={budget} />
        <UnitSwitch budget={budget} />
      </span>
      <SourceNote budget={budget} />
      {filter && (
        <label className={`inline-flex items-center gap-1.5 text-sm ${budget.budgetDiv == null ? "text-neutral-500" : "text-neutral-300"}`}>
          <input
            type="checkbox"
            checked={budget.onlyAffordable}
            disabled={budget.budgetDiv == null}
            onChange={(e) => budget.setOnlyAffordable(e.target.checked)}
            className="h-4 w-4 accent-amber-400"
          />
          only what I can afford
        </label>
      )}
    </div>
  );
}
