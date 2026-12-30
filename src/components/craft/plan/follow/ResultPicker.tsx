"use client";

import { ArrowRight } from "lucide-react";
import type { PlanDocument } from "../../../../core/craft/engine/planDocument";
import { percent } from "../money";
import { nextOf } from "../stepModel";
import { listed, type Choice } from "./walkText";

/** What the player can have in hand now, as big buttons: what changed, what he holds, where it leads. */

export interface PickerProps {
  mode: PlanDocument["mode"];
  numberOf: ReadonlyMap<string, number>;
  /** The step the results belong to, so that "again" can be said. */
  stepId: string;
  onPick: (row: number) => void;
}

export const TAP = "w-full rounded-md border border-line bg-neutral-950/60 px-3 py-2.5 text-left hover:border-amber-400/60 hover:bg-amber-400/5";

function Difference({ choice }: { choice: Choice }) {
  const { change } = choice;
  if (!change) return null;
  if (change.added.length === 0 && change.removed.length === 0) return <span className="block text-sm font-medium text-neutral-200">No change that matters</span>;
  return (
    <span className="block text-sm font-medium">
      {change.added.length > 0 && <span className="mr-3 text-emerald-300">+ {listed(change.added)}</span>}
      {change.removed.length > 0 && <span className="text-red-300">− {listed(change.removed)}</span>}
    </span>
  );
}

function nextText(choice: Choice, { mode, numberOf, stepId }: PickerProps): string {
  const next = nextOf(choice, numberOf, mode);
  if (next.stop === "new-base" || next.stop === "drop") return "give it up, new base";
  if (next.stop) return `stop: ${next.text.charAt(0).toLowerCase()}${next.text.slice(1)}`;
  if (next.stepNo === null) return "no step for this";
  return next.stepNo === numberOf.get(stepId) ? "do this again" : next.text;
}

export function ResultButtons({ choices, label, ...props }: PickerProps & { choices: readonly Choice[]; label: string }) {
  return (
    <ul aria-label={label} className="space-y-1.5">
      {choices.map((choice) => (
        <li key={choice.row}>
          <button type="button" onClick={() => props.onPick(choice.row)} className={`${TAP} flex items-start gap-3`}>
            <span className="w-11 shrink-0 pt-0.5 text-xs font-semibold tabular-nums text-neutral-400">{percent(choice.chance)}</span>
            <span className="min-w-0 flex-1 break-words">
              <Difference choice={choice} />
              {/* with no example of the change, what the item then holds is the headline */}
              {choice.now && <span className={choice.change ? "block text-xs text-neutral-300" : "block text-sm font-medium text-neutral-200"}>Now: {choice.now}</span>}
              {/* and with no short words at all, the plan's sentence is the headline */}
              {choice.words && <span className={choice.change || choice.now ? "block text-xs text-neutral-400" : "block text-sm text-neutral-200"}>{choice.words}</span>}
              {choice.reads && <span className="block text-sm font-medium text-amber-200">Only if it has: {choice.reads}</span>}
              <span className="block text-xs text-sky-300">Next: {nextText(choice, props)}</span>
            </span>
            <ArrowRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-neutral-500" />
          </button>
        </li>
      ))}
    </ul>
  );
}
