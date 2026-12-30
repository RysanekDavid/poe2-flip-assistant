"use client";

import { useState } from "react";
import type { DocStep, PlanDocument } from "../../../core/craft/engine/planDocument";
import { holds } from "./follow/walkText";
import { ECHOES_COST } from "./howToModel";
import { percent } from "./money";
import { plainName } from "./plainNames";
import type { ResultRow } from "./resultModel";
import { nextOf, RARE_RESULT_BELOW } from "./stepModel";

type DocChoice = NonNullable<DocStep["choose"]>[number];

/** What a step can give, how often, and what to do with each. Picking one shows it in "after". */

interface Props {
  step: DocStep;
  rows: readonly ResultRow[];
  mode: PlanDocument["mode"];
  numberOf: ReadonlyMap<string, number>;
  picked: number;
  onPick: (i: number) => void;
  onJump: (n: number) => void;
}

/** A stop is a sentence of ours, so it loses its capital; a currency name keeps its own. */
const lower = (text: string): string => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

function Then({ row, props }: { row: ResultRow; props: Props }) {
  const next = nextOf(row, props.numberOf, props.mode);
  // giving an item up means starting over, so the link goes where the player goes next
  if (next.stop === "new-base" || next.stop === "drop") {
    return (
      <button type="button" onClick={() => props.onJump(1)} className="rounded text-emerald-300 underline underline-offset-2">
        {next.stop === "drop" ? "Drop it, take a new base" : next.text} → back to step 1
      </button>
    );
  }
  if (next.stepNo === null) return <>{next.stop ? `then ${lower(next.text)}` : `then ${next.text}: this plan has no step for it`}</>;
  const tone = next.stop ? "text-emerald-300" : "text-sky-300 hover:text-sky-200";
  return (
    <button type="button" onClick={() => props.onJump(next.stepNo!)} className={`rounded underline underline-offset-2 ${tone}`}>
      {next.stepNo === props.numberOf.get(props.step.id) ? "do this step again" : `${next.text} → step ${next.stepNo}`}
    </button>
  );
}

function Result({ row, i, props }: { row: ResultRow; i: number; props: Props }) {
  const on = i === props.picked;
  return (
    <li className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-2 py-1.5 ${on ? "border-amber-400/60 bg-amber-400/5" : "border-line"}`}>
      <button type="button" aria-pressed={on} onClick={() => props.onPick(i)} className="flex min-w-0 flex-1 basis-60 items-baseline gap-2 rounded text-left">
        <span className="w-16 shrink-0 text-sm font-semibold tabular-nums text-neutral-100">{percent(row.chance)}</span>
        <span className="min-w-0 flex-1 break-words text-sm text-neutral-300">
          {row.words}
          {row.reads && <span className="block text-xs font-medium text-amber-200">Only if it has: {row.reads}</span>}
        </span>
      </button>
      <span className={`ml-auto text-right text-xs ${row.next.stop ? "font-semibold text-emerald-300" : "text-neutral-400"}`}>
        <Then row={row} props={props} />
      </span>
    </li>
  );
}

const optionName = (mod: DocChoice["mod"]): string => {
  if (mod.kind !== "mod") return mod.label;
  if (mod.wanted) return plainName(mod.label);
  return mod.blocks ? `an unwanted ${mod.side} that blocks ${plainName(mod.blocks)}` : `any other ${mod.side}`;
};

/** A reveal offers options: which to take, best first, and which are worth a reroll. */
export function Choices({ step }: Pick<Props, "step">) {
  if (!step.choose) return null;
  // a list with names of its own holds for every item of the step, its order between equals included
  const ordered = step.choose.every((c) => c.name !== undefined);
  const tied = ordered && new Set(step.choose.map((c) => c.worth)).size < step.choose.length;
  const names = (keep: boolean): string[] => [...new Set(step.choose!.filter((c) => c.keep === keep).map((c) => c.name ?? optionName(c.mod)))];
  const reroll = names(false);
  return (
    <div>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">From what is offered, take the highest on this list</p>
      {tied && <p className="mb-1 text-xs text-neutral-300">Where two are worth the same to you, take the one higher on the list: the odds here count on it.</p>}
      {!ordered && (step.group?.items ?? 1) > 1 && (
        <p className="mb-1 text-xs text-amber-300">This order is for the example item shown here ({holds(step.item)}). This step covers other items too, and on them the best pick can differ.</p>
      )}
      <ol className="list-decimal space-y-0.5 pl-6 text-sm text-neutral-300">
        {names(true).map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ol>
      {reroll.length > 0 && (
        <p className="mt-1 text-xs text-amber-300">
          Reroll instead, if you still can, when the best offered is: {reroll.join("; ")}. After the reroll take {ordered ? "the highest on the whole list, these included," : "the best of the three"} and find your item below.
        </p>
      )}
      {!step.action?.reroll && (step.action?.cost ?? 0) > 0 && (
        <p className="mt-1 text-xs text-neutral-400">
          Before you click Reveal, right-click Omen of Abyssal Echoes in your inventory to make it active. It lets you reroll the three options once. {ECHOES_COST}
        </p>
      )}
    </div>
  );
}

export function Results(props: Props) {
  const { step, rows, picked } = props;
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  const shown = rows.map((row, i) => ({ row, i, rare: row.chance < RARE_RESULT_BELOW && i !== picked && i > 0 }));
  const rare = shown.filter((x) => x.rare);
  const rest = step.leads ? (step.otherLeads ?? 0) : step.otherOutcomes;
  const stepless = step.noStep ?? 0;
  return (
    <div className="space-y-2">
      <Choices step={step} />
      <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
        {step.leads ? "After you use it, find your item here" : "What you can get, and what then"} · pick a line to see it in “after”
      </p>
      <ul className="space-y-1">
        {shown.filter((x) => all || !x.rare).map((x) => (
          <Result key={x.i} row={x.row} i={x.i} props={props} />
        ))}
      </ul>
      {rare.length > 0 && (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="rounded text-xs text-neutral-400 underline decoration-dotted underline-offset-2 hover:text-neutral-100">
          {all ? "hide rare results" : `${rare.length} rare ${rare.length === 1 ? "result" : "results"}: open if yours is not above`}
        </button>
      )}
      {rest >= 0.001 && (
        <p className="text-xs text-neutral-400">
          Anything else, {percent(rest)}: too rare to list here.
          {stepless >= 0.001 && ` Of all uses, ${percent(stepless)} end on an item with no step.`}
        </p>
      )}
    </div>
  );
}
