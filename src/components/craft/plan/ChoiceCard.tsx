"use client";

import { ArrowRight } from "lucide-react";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { ItemWindow } from "../../ui/item/ItemWindow";
import { answerOf, chosenStart } from "./answerModel";
import { Bows, BuyingNote } from "./BuyingNote";
import { CheaperStart } from "./PlanAnswer";
import { basesText, figuresOf, planName } from "./choiceModel";
import { aimedItem, contextOf } from "./docItemView";
import { aimShareText, supplyText } from "./figures";
import { duration, reliesOnResale } from "./goalModel";
import { about, budgetText, money, signedMoney } from "./money";
import { riskOf } from "./riskModel";

/** One bow a player can choose: what comes out and what it takes, in a few words. */

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-md border border-line bg-neutral-950/60 px-2.5 py-1.5">
      <dt className="text-xs text-neutral-400">{label}</dt>
      <dd className="text-base font-semibold tabular-nums text-neutral-100">{value}</dd>
    </div>
  );
}

const timeText = (seconds: number | null): string => (seconds === null ? "unknown" : `about ${duration(seconds)}`);

/** Money first, then what comes of it: a sale plan's risk stands right under its profit. */
function Figures({ plan }: { plan: ServedPlan }) {
  const doc = plan.document;
  const ex = plan.exaltPerDivine;
  const { cost, budget, seconds, bases, perBase, perSale } = figuresOf(doc);
  const sells = doc.mode === "sell";
  const start = chosenStart(doc);
  const risk = start ? riskOf(doc, start) : null;
  const supply = start && sells ? supplyText(start, ex) : null;
  return (
    <>
      <dl className="grid grid-cols-2 gap-1.5">
        <Figure label={sells ? "Money needed, average" : "Average cost"} value={money(cost, ex)} />
        <Figure label={sells ? "Money needed, 8 times in 10" : "Enough 8 times in 10"} value={budgetText(budget, ex)} />
        {sells && <Figure label="Profit per base" value={signedMoney(perBase, ex)} />}
        {sells && <Figure label="Profit per sale" value={signedMoney(perSale, ex)} />}
      </dl>
      {risk && <p className="text-sm font-medium text-amber-200">{risk.text}</p>}
      <dl className="grid grid-cols-2 gap-1.5">
        <Figure label={sells ? "Your time for one sale" : "Your time"} value={timeText(seconds)} />
        <Figure label="Bases" value={bases === null ? "unknown" : basesText(bases)} />
      </dl>
      {supply && <p className="text-xs text-neutral-400">{supply}</p>}
    </>
  );
}

interface CardProps {
  plan: ServedPlan;
  nowMs: number;
  currentLeague: string;
  /** Alone in its row: the item on the left, its numbers on the right. */
  wide: boolean;
  onChoose: () => void;
}

export function ChoiceCard({ plan, nowMs, currentLeague, wide, onChoose }: CardProps) {
  const doc = plan.document;
  const start = chosenStart(doc);
  const aim = start ? aimedItem(doc, contextOf(doc, start)) : null;
  const { head, detail } = planName(doc);
  const refused = reliesOnResale(doc);
  return (
    <article aria-label={detail ? `${head}: ${detail}` : head} className="flex min-w-0 flex-col gap-2 rounded-lg border border-line bg-surface/60 p-3">
      {/* said first: a player should not read on about a craft that buying beats */}
      {!refused && <BuyingNote plan={plan} nowMs={nowMs} />}
      <div>
        <h4 className="text-base font-semibold text-neutral-100">{head}</h4>
        {detail && <p className="text-sm text-neutral-300">{detail}</p>}
      </div>
      {doc.league !== currentLeague && <p className="text-xs text-amber-300">This plan is for {doc.league}, not for {currentLeague}.</p>}
      {refused ? (
        <p className="text-sm text-amber-200">This plan is not shown: its cost counts on selling the items that fail.</p>
      ) : (
        <div className={`flex grow flex-col gap-2 ${wide ? "lg:grid lg:grid-cols-2 lg:items-center lg:gap-6" : ""}`}>
          <div className="space-y-2">
            {doc.mode === "sell" && doc.verdict.kind !== "craft" && <p className="text-sm font-medium text-amber-200">{answerOf(doc, plan.exaltPerDivine).headline}</p>}
            {aim && <ItemWindow item={aim.item} note={aim.note} />}
            {/* a sale plan shows its best result, which most bases do not reach */}
            {aim && aim.sale !== null && start && (
              <p className="text-center text-xs text-neutral-400">
                Should sell for {about(aim.sale, plan.exaltPerDivine)}.{aim.chance !== null && ` ${aimShareText(doc, start, aim.chance)}`}
              </p>
            )}
            <Bows plan={plan} />
          </div>
          <div className="flex grow flex-col gap-2">
            <Figures plan={plan} />
            <CheaperStart plan={plan} />
            <button
              type="button"
              onClick={onChoose}
              className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-amber-400/70 bg-amber-400/10 px-3 text-sm font-semibold text-amber-100 hover:bg-amber-400/20"
            >
              Show how to craft it
              <ArrowRight aria-hidden className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
