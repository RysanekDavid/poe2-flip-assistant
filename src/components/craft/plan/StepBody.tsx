"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { ItemWindow } from "../../ui/item/ItemWindow";
import { LabelledItem } from "../StepItemsPanel";
import { assumedUsed, namesAssumed, unsteady } from "./assumedModel";
import { itemView } from "./docItemView";
import { missingNext } from "./figures";
import { isCut } from "./follow/walkText";
import { GuessNote, NOTE } from "./GuessNote";
import { instructionsOf } from "./howToModel";
import { HowToList } from "./HowToList";
import { about, askingText, money, percent } from "./money";
import { RollAgain } from "./RollAgain";
import { ruleText } from "./plainNames";
import type { StepCardProps } from "./PlanStepCard";
import { firstRow, resultRows } from "./resultModel";
import { Results } from "./StepResults";

/** An open step: when it applies, what to click, the item before and after, and every result's next move. */

export function SaleNow({ step, plan }: Pick<StepCardProps, "step" | "plan">) {
  // a goal is not sold, and the figure prices the bow without everything it was crafted for
  if (plan.document.mode === "goal") return null;
  const ex = plan.exaltPerDivine;
  const sale = step.sellNow === null ? "nobody priced it" : `should sell for ${about(step.sellNow, ex)}${askingText(step.ask, ex)}`;
  return <p className="text-xs text-neutral-400">This item as it is: {sale}.</p>;
}

function Alternatives({ step, plan }: Pick<StepCardProps, "step" | "plan">) {
  if (step.alternatives.length === 0) return null;
  const guessed = unsteady(assumedUsed(plan.document));
  return (
    <details className="text-xs text-neutral-400">
      <summary className="cursor-pointer hover:text-neutral-200">Other choices here</summary>
      <ul className="mt-1 space-y-0.5 pl-3">
        {step.alternatives.map((a) => (
          <li key={a.id}>
            {a.label}: {a.worse > 0 ? `${money(a.worse, plan.exaltPerDivine)} worse` : "about as good"}
            {namesAssumed(a.label, guessed) && <span className="text-amber-300"> (price is a guess)</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** When the step applies and what to click, before anything is spent. */
function Instructions({ step, plan, context }: Pick<StepCardProps, "step" | "plan" | "context">) {
  const lines = instructionsOf(step, plan.howTo, context);
  return (
    <div className="space-y-1 text-sm">
      {step.group && (
        <p className="text-neutral-300">
          <span className="mr-1.5 text-xs uppercase tracking-wide text-neutral-400">You are here when</span>
          {ruleText(step.group.rule)}
        </p>
      )}
      <HowToList lines={lines} />
    </div>
  );
}

/** A stop says what to do with the item and, where the craft goes on, how to start over. */
function StartAgain({ step, plan, numberOf, onJump }: Pick<StepCardProps, "step" | "plan" | "numberOf" | "onJump">) {
  const first = plan.document.plan?.steps[0];
  const start = plan.document.starts.find((s) => s.id === plan.document.plan?.startId);
  if ((step.stop !== "new-base" && step.stop !== "drop") || !first || !start) return null;
  return (
    <p className="text-sm text-neutral-100">
      Stop crafting this one. Get another {start.label} and{" "}
      <button type="button" onClick={() => onJump(numberOf.get(first.id)!)} className="rounded text-sky-300 underline underline-offset-2 hover:text-sky-200">
        go back to step {numberOf.get(first.id)}
      </button>
      .
    </p>
  );
}

export function StepBody({ step, plan, context, numberOf, onJump }: StepCardProps) {
  const byId = new Map(plan.document.plan?.steps.map((s) => [s.id, s]));
  const rows = resultRows(step, byId, context);
  const [picked, setPicked] = useState(() => firstRow(step, rows));
  const before = itemView(step.item, context);
  const shown = rows[picked]?.item;
  const after = shown && !isCut(step, shown) ? itemView(shown, context) : null;
  const missing = missingNext(step);
  return (
    <div className="space-y-3 border-t border-line p-2.5 sm:p-3">
      <Instructions step={step} plan={plan} context={context} />
      <StartAgain step={step} plan={plan} numberOf={numberOf} onJump={onJump} />
      <RollAgain step={step} />
      {after ? (
        <div className="grid items-start gap-3 md:grid-cols-[minmax(0,22rem)_auto_minmax(0,22rem)] md:justify-center">
          <LabelledItem label="before">
            <ItemWindow item={before} />
          </LabelledItem>
          <ArrowRight aria-hidden className="h-6 w-6 rotate-90 self-center justify-self-center text-amber-500/70 md:rotate-0" />
          <LabelledItem label={step.leads ? "after, for example" : "after"} tone="text-emerald-300">
            <ItemWindow item={after} previous={before} />
          </LabelledItem>
        </div>
      ) : (
        <div className="mx-auto max-w-[22rem]">
          <ItemWindow item={before} />
        </div>
      )}
      <GuessNote step={step} plan={plan} />
      {missing && missing.share >= 0.05 && (
        <p className={NOTE}>
          After {percent(missing.share)} of uses the next move is {missing.labels.join(" or ")}. This plan has no step for it: set that item aside.
        </p>
      )}
      <Results step={step} rows={rows} mode={plan.document.mode} numberOf={numberOf} picked={picked} onPick={setPicked} onJump={onJump} />
      <SaleNow step={step} plan={plan} />
      <Alternatives step={step} plan={plan} />
    </div>
  );
}
