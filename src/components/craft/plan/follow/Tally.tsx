"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import type { ServedPlan } from "../../../../lib/craftPlanContract";
import { chosenStart } from "../answerModel";
import { itemWord } from "../figures";
import { budgetText, money } from "../money";
import { spent, type Walked } from "./walkModel";

/** What this session has used, beside what the plan expects. Kept in the browser only. */

function plural(n: number, word: string): string {
  return `${n} ${n === 1 ? word : `${word}s`}`;
}

function Reset({ onReset }: { onReset: () => void }) {
  const [asked, setAsked] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        if (asked) onReset();
        setAsked(!asked);
      }}
      onBlur={() => setAsked(false)}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm ${asked ? "border-red-400/70 text-red-200" : "border-line text-neutral-300"}`}
    >
      <RotateCcw aria-hidden className="h-3.5 w-3.5" />
      {asked ? "Tap again to clear" : "Reset session"}
    </button>
  );
}

export function Tally({ plan, walked, onReset }: { plan: ServedPlan; walked: Walked; onReset: () => void }) {
  const ex = plan.exaltPerDivine;
  const start = chosenStart(plan.document);
  const total = start ? spent(walked, start.owned ? 0 : start.price.value) : null;
  const needed = start && !start.owned ? start.moneyNeeded : null;
  const goal = plan.document.mode === "goal" ? `one finished ${itemWord(plan.document)}` : "one sale";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-surface/60 px-3 py-2">
      <div aria-live="polite" className="min-w-0 text-sm">
        <p className="text-neutral-100">
          This session: {plural(walked.bases, "base")}, {plural(walked.uses, "use")}, {total === null ? "cost unknown" : total === 0 ? "nothing spent" : `about ${money(total, ex)} spent`}
        </p>
        {walked.uses > 0 && (
          <p className="text-xs text-neutral-400">
            Materials at average prices {money(walked.materials, ex)}
            {walked.unpriced > 0 && `, ${plural(walked.unpriced, "use")} not fully priced`}
          </p>
        )}
        {needed && (
          <p className="text-xs text-neutral-400">
            The plan for {goal}: {money(needed.mean, ex)} on average, {budgetText(needed.eightInTen, ex)} is enough 8 times in 10.
          </p>
        )}
      </div>
      {walked.events.length > 0 && <Reset onReset={onReset} />}
    </div>
  );
}
