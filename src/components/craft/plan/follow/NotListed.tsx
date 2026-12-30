"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { DocStep, PlanDocument } from "../../../../core/craft/engine/planDocument";
import { boughtFloor } from "../boughtFloor";
import { strayText, unlistedText } from "../figures";
import { describesItem } from "../resultModel";
import { stepTitle } from "../stepModel";
import { BlockerKey } from "./BlockerKey";
import { blockingSides, type Sides } from "./blockingText";
import { SIDES, stepsHolding, unwantedOn, wantedOf, type Unwanted, type Wanted } from "./modSearch";
import { ResultButtons, TAP, type PickerProps } from "./ResultPicker";
import { holds, ruleOf, type Choice } from "./walkText";

/** A result the list does not show: the rare lines first, then a search by the wanted mods. */

interface Props extends PickerProps {
  doc: PlanDocument;
  rare: readonly Choice[];
  /** Rarities this step's results come in; empty when unknown. */
  rarities: ReadonlySet<string>;
  onFound: (stepId: string) => void;
  onUnlisted: () => void;
}

/** Every one can be taken: an item that is on the list but cannot be picked reads as not on it. */
export function Matches({ steps, doc, onFound }: { steps: readonly DocStep[]; doc: PlanDocument; onFound: (id: string) => void }) {
  const floor = boughtFloor(doc);
  if (steps.length === 0) return <p className="text-sm text-neutral-400">No step holds exactly these.</p>;
  const held = (step: DocStep, clear?: Sides): string =>
    holds(step.item, floor, step.stop === "drop" || step.stop === "new-base", clear, { rule: ruleOf(step) ?? "", single: !step.group || describesItem(step.group.rule) });
  const texts = steps.flatMap((step) => [held(step), ruleOf(step) ?? ""]);
  const sides = blockingSides(texts);
  return (
    <>
      <p className="text-xs text-neutral-400">Read the last line of each: take the one that is true of your item.</p>
      {steps.length > 6 && <p className="text-xs text-neutral-400">{steps.length} steps fit, the most common first. Scroll for the rest.</p>}
      <BlockerKey doc={doc} held={null} texts={texts} />
      <ul aria-label="steps with these mods" className="max-h-[28rem] space-y-1.5 overflow-y-auto">
        {steps.map((step) => (
          <li key={step.id}>
            <button type="button" onClick={() => onFound(step.id)} className={TAP}>
              <span className="block text-sm font-medium text-neutral-100">{stepTitle(step, doc.mode)}</span>
              <span className="block text-xs text-neutral-300">{held(step, sides)}</span>
              <span className="block text-xs text-neutral-400">{ruleOf(step)}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const chip = (on: boolean): string => `min-h-11 rounded-md border px-3 text-sm ${on ? "border-amber-400/70 bg-amber-400/10 text-amber-100" : "border-line text-neutral-300"}`;

/** Past this many matches, reading them all is slower than counting the unwanted mods first. */
const NARROW_FROM = 9;

/** The counts found on one side, as buttons; nothing where they are all the same. */
function Count({ side, steps, picked, onPick }: { side: keyof Unwanted; steps: readonly DocStep[]; picked: number | null; onPick: (n: number | null) => void }) {
  const counts = [...new Set(steps.flatMap((s) => unwantedOn(s)?.[side] ?? []))].sort((a, b) => a - b);
  if (counts.length < 2) return null;
  return (
    <div role="group" aria-label={`how many unwanted ${side}es are on your item`} className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm text-neutral-200">Unwanted {side}es on it:</span>
      {counts.map((n) => (
        <button key={n} type="button" aria-pressed={picked === n} onClick={() => onPick(picked === n ? null : n)} className={chip(picked === n)}>
          {n}
        </button>
      ))}
    </div>
  );
}

/** The matches, and where they are many, counts of unwanted mods to cut them down by. */
function Narrowed({ steps, doc, onFound }: { steps: readonly DocStep[]; doc: PlanDocument; onFound: (id: string) => void }) {
  const [counts, setCounts] = useState<Partial<Record<keyof Unwanted, number | null>>>({});
  const many = steps.length >= NARROW_FROM;
  // a count no match has any more, after another mod was ticked, rules nothing out
  const held = (side: keyof Unwanted): number | null => {
    const n = counts[side];
    return many && n != null && steps.some((s) => unwantedOn(s)?.[side] === n) ? n : null;
  };
  // a step that drops the item is written without its unwanted mods, so no count rules it out
  const shown = steps.filter((s) => SIDES.every((side) => held(side) === null || (unwantedOn(s)?.[side] ?? held(side)) === held(side)));
  return (
    <>
      {many && SIDES.map((side) => <Count key={side} side={side} steps={steps} picked={held(side)} onPick={(n) => setCounts((c) => ({ ...c, [side]: n }))} />)}
      <Matches steps={shown} doc={doc} onFound={onFound} />
    </>
  );
}

function Search({ doc, rarities, onFound, onUnlisted }: Props) {
  const [picked, setPicked] = useState<readonly Wanted[]>([]);
  const solved = doc.plan!;
  const flip = (w: Wanted): void => setPicked((p) => (p.some((x) => x.name === w.name) ? p.filter((x) => x.name !== w.name) : [...p, w]));
  return (
    <div className="space-y-2">
      <p className="text-sm text-neutral-200">Still not there? Tick the wanted mods your item has now.</p>
      <div role="group" aria-label="wanted mods on your item" className="flex flex-wrap gap-1.5">
        {wantedOf(doc, solved).map((w) => {
          const on = picked.some((x) => x.name === w.name);
          return (
            <button key={w.name} type="button" aria-pressed={on} onClick={() => flip(w)} className={chip(on)}>
              {w.name}
            </button>
          );
        })}
      </div>
      <Narrowed steps={stepsHolding(doc, solved, picked, rarities)} doc={doc} onFound={onFound} />
      <button type="button" onClick={onUnlisted} className={`${TAP} text-sm text-neutral-200`}>
        None of these fits my item
      </button>
    </div>
  );
}

export function NotListed(props: Props) {
  const [open, setOpen] = useState(false);
  const { rare, mode, numberOf, stepId, onPick } = props;
  const stray = strayText(props.doc);
  const unlisted = unlistedText(props.doc);
  return (
    <div className="space-y-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex min-h-11 items-center gap-1.5 rounded text-sm text-neutral-300 hover:text-neutral-100">
        <ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${open ? "" : "-rotate-90"}`} />
        It isn&apos;t in this list
      </button>
      {unlisted && <p className="text-xs text-neutral-400">{unlisted}</p>}
      {stray && <p className="text-xs text-neutral-400">{stray}</p>}
      {open && (
        <div className="space-y-3">
          {rare.length > 0 && <ResultButtons choices={rare} label="rare results" mode={mode} numberOf={numberOf} stepId={stepId} onPick={onPick} />}
          <Search {...props} />
        </div>
      )}
    </div>
  );
}
