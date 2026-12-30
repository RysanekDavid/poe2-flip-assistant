"use client";

import { forwardRef } from "react";
import type { DocItem, DocStep } from "../../../../core/craft/engine/planDocument";
import type { ServedPlan } from "../../../../lib/craftPlanContract";
import { ItemWindow } from "../../../ui/item/ItemWindow";
import { LabelledItem } from "../../StepItemsPanel";
import { itemView, type ItemContext } from "../docItemView";
import { GuessNote } from "../GuessNote";
import { instructionsOf } from "../howToModel";
import { HowToList } from "../HowToList";
import { about } from "../money";
import { itemWord, strayText } from "../figures";
import { OddsNote } from "../OddsNote";
import { resultRows } from "../resultModel";
import { RollAgain } from "../RollAgain";
import { SaleNow } from "../StepBody";
import { Choices } from "../StepResults";
import { stepTitle, stopText } from "../stepModel";
import { NotListed } from "./NotListed";
import { BlockerKey } from "./BlockerKey";
import { ResultButtons } from "./ResultPicker";
import type { Walked, WalkEvent } from "./walkModel";
import { choicesOf, ruleOf, textsOf, type Choice } from "./walkText";

/** The one card in view: the item in hand, what to do with it and what came out. */

export interface CardProps {
  plan: ServedPlan;
  context: ItemContext;
  walked: Walked;
  numberOf: ReadonlyMap<string, number>;
  onMove: (event: WalkEvent) => void;
  onNewBase: () => void;
}

/** Lines rarer than this wait behind "it isn't in this list". */
const LISTED_FROM = 0.05;

const NEW_BASE = "min-h-12 w-full rounded-md border border-emerald-500/60 bg-emerald-950/40 px-3 text-sm font-semibold text-emerald-200 hover:bg-emerald-900/40";

const stepOf = ({ plan, walked }: Pick<CardProps, "plan" | "walked">): DocStep | null => {
  const at = walked.at;
  const id = at.kind === "no-step" ? null : at.stepId;
  return plan.document.plan?.steps.find((s) => s.id === id) ?? null;
};

function titleOf(props: CardProps, step: DocStep | null): string {
  const { at } = props.walked;
  const mode = props.plan.document.mode;
  if (at.kind === "no-step") return "The plan ends here";
  if (at.kind === "new-base") return "Give this one up";
  if (at.kind === "stop") return `Stop: ${stopText(at.stop, mode)}`;
  return `Step ${props.numberOf.get(at.stepId)}: ${stepTitle(step!, mode)}`;
}

function Craft({ step, ...props }: CardProps & { step: DocStep }) {
  const byId = new Map(props.plan.document.plan!.steps.map((s) => [s.id, s]));
  const rows = resultRows(step, byId, props.context);
  const choices = choicesOf(step, rows, props.context.floor);
  const listed = (c: Choice): boolean => c.chance >= LISTED_FROM || c.row === 0;
  const pick = (row: number): void => props.onMove({ kind: "result", step: step.id, row });
  const shared = { mode: props.plan.document.mode, numberOf: props.numberOf, stepId: step.id, onPick: pick };
  return (
    <>
      <HowToList lines={instructionsOf(step, props.plan.howTo, props.context)} />
      <GuessNote step={step} plan={props.plan} />
      <Choices step={step} />
      <h5 className="pt-1 text-base font-semibold text-neutral-100">What did you get?</h5>
      <BlockerKey doc={props.plan.document} held={step.item} texts={choices.flatMap(textsOf)} />
      <ResultButtons {...shared} choices={choices.filter(listed)} label="results" />
      <NotListed
        {...shared}
        key={step.id}
        doc={props.plan.document}
        rare={choices.filter((c) => !listed(c))}
        rarities={new Set(rows.flatMap((r) => (r.item ? [r.item.rarity] : [])))}
        onFound={(to) => props.onMove({ kind: "found", step: step.id, to })}
        onUnlisted={() => props.onMove({ kind: "unlisted", step: step.id })}
      />
      <OddsNote doc={props.plan.document} />
    </>
  );
}

/** A plan is a list of limited length, so say what happened and what to do, not just that it is missing. */
function NoStep({ plan, move }: { plan: ServedPlan; move: string | null }) {
  const stray = strayText(plan.document);
  const word = itemWord(plan.document);
  return (
    <div className="space-y-2 text-sm text-neutral-200">
      <p className="font-semibold">This is a rare result, and the plan does not follow the item past it.{stray && ` ${stray}`}</p>
      {move && <p>Its next move here would be {move}, but it does not say what comes after.</p>}
      <p>What to do:</p>
      <ol className="list-decimal space-y-1 pl-5">
        <li>Spend no more currency on this {word}.</li>
        <li>Look up what {word}s like it are asked at before you vendor or drop it. The plan has not judged what it is worth.</li>
        <li>Start over with a new base. If you picked the wrong line, press Back.</li>
      </ol>
    </div>
  );
}

/** A stop, a restart or the end of the list: what to do with the item, then a fresh base. */
function End({ step, ...props }: CardProps & { step: DocStep | null }) {
  const { at } = props.walked;
  const { document: doc, exaltPerDivine } = props.plan;
  const start = doc.starts.find((s) => s.id === doc.plan?.startId);
  const sellable = doc.mode === "sell" && at.kind === "new-base" && step?.sellNow != null;
  return (
    <>
      {at.kind === "no-step" && <NoStep plan={props.plan} move={at.move} />}
      {sellable && <p className="text-sm text-neutral-200">Sell it first if someone buys it: it should bring {about(step.sellNow, exaltPerDivine)}.</p>}
      {at.kind === "stop" && at.stop === "use" && <p className="text-sm text-neutral-200">You are done. Use it.</p>}
      {at.kind === "stop" && step && <RollAgain step={step} counter={{ used: props.walked.orbs, onUse: () => props.onMove({ kind: "orb", step: step.id }) }} />}
      {at.kind === "stop" && step && <SaleNow step={step} plan={props.plan} />}
      {start && !start.owned && (
        <button type="button" onClick={props.onNewBase} className={NEW_BASE}>
          Start over with a new base
          <span className="block text-xs font-normal">{start.label}</span>
        </button>
      )}
    </>
  );
}

/** The engine's whole condition is long: kept for the player who doubts he is on the right card. */
function AppliesWhen({ rule }: { rule: string }) {
  return (
    <details className="text-xs text-neutral-400">
      <summary className="min-h-8 cursor-pointer py-2">When does this step apply?</summary>
      <p>You are here when: {rule}</p>
    </details>
  );
}

function InHand({ item, step, context }: { item: DocItem | null; step: DocStep | null; context: ItemContext }) {
  if (!item) return null;
  const example = (step?.group?.items ?? 1) > 1;
  return (
    <div className="mx-auto w-full max-w-[22rem]">
      <LabelledItem label={example ? "your item, for example" : "your item now"}>
        <ItemWindow item={itemView(item, context)} />
      </LabelledItem>
    </div>
  );
}

export const WalkCard = forwardRef<HTMLHeadingElement, CardProps>(function WalkCard(props, ref) {
  const step = stepOf(props);
  const { at, item } = props.walked;
  const rule = at.kind === "step" && step ? ruleOf(step) : null;
  return (
    <article aria-labelledby="walk-card-title" className={`space-y-3 rounded-lg border bg-surface/60 p-3 sm:p-4 ${at.kind === "step" ? "border-amber-400/60" : "border-emerald-600/50"}`}>
      <h4 id="walk-card-title" ref={ref} tabIndex={-1} className="scroll-mt-[calc(var(--shell-h,0px)+0.5rem)] text-lg font-semibold text-neutral-100">
        {titleOf(props, step)}
      </h4>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <InHand item={item} step={step} context={props.context} />
        <div className="min-w-0 space-y-3">
          {at.kind === "step" && step ? <Craft {...props} step={step} /> : <End {...props} step={step} />}
          {rule && <AppliesWhen key={step!.id} rule={rule} />}
        </div>
      </div>
    </article>
  );
});
