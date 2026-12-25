"use client";

import { useState } from "react";
import type { Intent } from "../../../core/tools/craftmoves/intent";
import type { CraftMovesResponse } from "../../../lib/tools/craftMovesContract";
import { BudgetControl } from "../cost/BudgetControl";
import { useCraftBudget } from "../cost/useCraftBudget";
import { IntentMoves } from "./IntentMoves";
import { ItemIntentCard } from "./ItemIntentCard";

/** "My item, what now?": the pasted item and the moves for whatever is tapped on it. */
export function ItemIntentPanel({ r }: { r: CraftMovesResponse }) {
  const [intent, setIntent] = useState<Intent | null>(null);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const budget = useCraftBudget(r.rates.chaosPerDivine);
  const onIntent = (next: Intent | null): void => {
    setIntent(next);
    // asking to change a mod takes back "keep" on it
    if (next?.kind === "change") setKept((set) => new Set([...set].filter((k) => k !== next.key)));
  };
  const onKeep = (key: string): void => {
    setKept((set) => (set.has(key) ? new Set([...set].filter((k) => k !== key)) : new Set([...set, key])));
    setIntent((current) => (current?.kind === "change" && current.key === key ? null : current));
  };
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <ItemIntentCard r={r} choice={{ intent, kept, onIntent, onKeep }} />
      <section aria-label="what now" className="space-y-3 rounded-lg border border-line bg-neutral-950/60 p-3">
        <h3 className="text-lg font-semibold text-neutral-100">What now?</h3>
        <BudgetControl budget={budget} />
        <IntentMoves r={r} intent={intent} kept={kept} budget={budget} />
      </section>
    </div>
  );
}
