"use client";

import { useEffect, useState } from "react";
import { MONEY_UNITS, type Money, type MoneyUnit } from "../../core/craftBudget";
import { parseAmount } from "./moneyInput";

const UNIT_LABEL: Record<MoneyUnit, string> = { div: "Divine", chaos: "Chaos", ex: "Exalted" };

interface Props {
  value: Money | null;
  defaultUnit: MoneyUnit;
  onChange: (next: Money | null) => void;
  label: string;
  placeholder?: string;
}

/** An amount with its currency. Emptying it clears the value; an unreadable draft is flagged and changes nothing. */
export function MoneyField({ value, defaultUnit, onChange, label, placeholder }: Props) {
  const [draft, setDraft] = useState("");
  const [unit, setUnit] = useState<MoneyUnit>(defaultUnit);
  useEffect(() => {
    if (value) setUnit(value.unit);
    // keep "1," or "1.0" as typed while it still means the stored amount
    setDraft((d) => (parseAmount(d) === (value?.amount ?? null) ? d : value ? String(value.amount) : ""));
  }, [value]);
  const invalid = draft.trim() !== "" && parseAmount(draft) == null;

  const type = (text: string): void => {
    setDraft(text);
    const amount = parseAmount(text);
    if (amount != null) onChange({ amount, unit });
    else if (text.trim() === "") onChange(null);
  };
  const pickUnit = (next: MoneyUnit): void => {
    setUnit(next);
    const amount = parseAmount(draft);
    if (amount != null) onChange({ amount, unit: next });
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        placeholder={placeholder}
        aria-label={label}
        aria-invalid={invalid}
        title={invalid ? "a number above 0" : label}
        onChange={(e) => type(e.target.value)}
        className={`h-9 w-24 rounded-md border bg-neutral-950 px-2.5 text-sm tabular-nums text-neutral-100 ${invalid ? "border-red-500/70" : "border-neutral-700"}`}
      />
      <select
        value={unit}
        aria-label={`${label}: currency`}
        onChange={(e) => {
          const next = MONEY_UNITS.find((u) => u === e.target.value);
          if (next) pickUnit(next);
        }}
        className="h-9 rounded-md border border-neutral-700 bg-neutral-950 px-2 text-sm text-neutral-200"
      >
        {MONEY_UNITS.map((u) => (
          <option key={u} value={u}>
            {UNIT_LABEL[u]}
          </option>
        ))}
      </select>
    </span>
  );
}
