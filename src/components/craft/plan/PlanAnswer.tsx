import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { singular } from "../../ui/item/itemNoun";
import { ItemWindow } from "../../ui/item/ItemWindow";
import { LabelledItem } from "../StepItemsPanel";
import { ageText, planAge } from "./ageModel";
import { answerOf, chosenStart, type Answer, type AnswerTone, type DocStart } from "./answerModel";
import { assumedUsed, guessText, isSteady, steadyText, unsteady } from "./assumedModel";
import { BuyingNote } from "./BuyingNote";
import { aimedItem, boughtView, contextOf, itemView } from "./docItemView";
import { aimShareText } from "./figures";
import { cheaperStartText } from "./goalModel";
import { about, askingText, limitText, money, percent } from "./money";
import { PlanStats } from "./PlanStats";
import { TradeSearch } from "./TradeSearch";

/** The answer first: one sentence, the item to buy beside the item to aim for, and the money. */

const TONE: Record<AnswerTone, string> = {
  craft: "border-amber-400/60",
  sell: "border-emerald-500/60",
  buy: "border-sky-500/60",
  skip: "border-red-500/60",
  unknown: "border-neutral-600",
  close: "border-amber-400/60 border-dashed",
};

const WINDOW_LABEL: Record<AnswerTone, { start: string; aim: string }> = {
  craft: { start: "What to buy", aim: "What to aim for" },
  close: { start: "What to buy", aim: "What to aim for" },
  sell: { start: "The item", aim: "What a finished one looks like" },
  buy: { start: "If you craft anyway, buy this", aim: "What you would be crafting" },
  skip: { start: "Best start", aim: "What you would be making" },
  unknown: { start: "Best start so far", aim: "What you would be making" },
};

function Under({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-center text-xs text-neutral-400">{children}</p>;
}

function Items({ plan, start, tone }: { plan: ServedPlan; start: DocStart; tone: AnswerTone }) {
  const context = contextOf(plan.document, start);
  const aim = aimedItem(plan.document, context);
  const labels = start.owned ? { start: "Your item", aim: WINDOW_LABEL[tone].aim } : WINDOW_LABEL[tone];
  const ex = plan.exaltPerDivine;
  const { price } = start;
  const sells = plan.document.mode === "sell";
  const bought = !start.owned && (tone === "craft" || tone === "close" || (tone === "buy" && plan.document.mode === "goal"));
  // an item the player already holds is shown as it is; one to buy shows only what to search for
  const first = bought ? boughtView(start.item, context) : { item: itemView(start.item, context), note: null };
  return (
    <div className="grid items-start gap-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <LabelledItem label={labels.start}>
        <ItemWindow item={first.item} note={first.note} />
        {bought && price.value !== null && (
          <Under>
            {price.low !== null && price.high !== null && price.high > price.low && <>Listed {money(price.low, ex)} to {money(price.high, ex)}. </>}
            {sells && <>Worth paying up to {limitText(start.worthPaying, ex)}.</>}
          </Under>
        )}
        {bought && (
          <p className="mt-1 text-center">
            <TradeSearch url={plan.links[start.id]} />
          </p>
        )}
      </LabelledItem>
      <ArrowRight aria-hidden className="h-6 w-6 rotate-90 self-center justify-self-center text-amber-500/70 md:rotate-0" />
      {aim && (
        <LabelledItem label={labels.aim} tone="text-emerald-300">
          <ItemWindow item={aim.item} note={aim.note} />
          {aim.sale !== null && (
            <Under>
              Should sell for {about(aim.sale, ex)}{askingText(aim.ask, ex)}.{aim.chance !== null && ` ${aimShareText(plan.document, start, aim.chance)}`}
            </Under>
          )}
        </LabelledItem>
      )}
    </div>
  );
}

/** The one caveat that matters most stays in sight, with the age of the prices. */
function AskingLine({ plan, nowMs }: { plan: ServedPlan; nowMs: number }) {
  const age = planAge(plan.document, nowMs, plan.leagueStartMs);
  const share = plan.document.saleShares.find((s) => s.current)?.share;
  return (
    <p className="text-sm text-neutral-300">
      {singular(plan.document.itemClass)} prices are what sellers ask, not what buyers paid.{share !== undefined && ` Sale figures count on ${percent(share)} of the ask.`}{" "}
      <span className={age.stale ? "text-amber-300" : "text-neutral-400"}>Oldest price: {ageText(age.oldestMs)}.</span>
    </p>
  );
}

/** Where the sentence under the headline is the reason itself, it is not folded away. */
const DETAIL_SHOWN: ReadonlySet<AnswerTone> = new Set(["sell", "skip", "unknown"]);

/** The verdict in one sentence, with what a player needs to act; the reasoning waits behind a press. */
function Verdict({ plan, nowMs, answer }: { plan: ServedPlan; nowMs: number; answer: Answer }) {
  const ex = plan.exaltPerDivine;
  const assumed = assumedUsed(plan.document);
  const open = unsteady(assumed);
  const shown = DETAIL_SHOWN.has(answer.tone);
  const folded = [...(!shown && answer.detail ? [answer.detail] : []), ...assumed.filter(isSteady).map((a) => steadyText(a, ex))];
  return (
    <div className={`border-l-4 pl-3 ${TONE[answer.tone]}`}>
      <h3 className="text-balance text-lg font-semibold leading-snug text-neutral-100 sm:text-xl">{answer.headline}</h3>
      {shown && answer.detail && <p className="mt-1 text-sm text-neutral-300">{answer.detail}</p>}
      <div className="mt-1">
        <AskingLine plan={plan} nowMs={nowMs} />
        {/* a price that could change the answer is a risk, so it is never folded */}
        {open.length > 0 && <p className="mt-1 text-sm text-amber-300">{guessText(open, ex)}</p>}
      </div>
      {folded.length > 0 && (
        <details className="text-sm text-neutral-400">
          <summary className="min-h-8 cursor-pointer py-1.5 hover:text-neutral-200">More about this answer</summary>
          {folded.map((line) => (
            <p key={line} className="mt-1">
              {line}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

/** Said on the page, not left in the table of starts below the steps. */
export function CheaperStart({ plan }: { plan: ServedPlan }) {
  const text = cheaperStartText(plan.document, plan.exaltPerDivine);
  return text ? <p className="rounded-md border border-amber-400/40 px-3 py-2 text-sm text-amber-100">{text}</p> : null;
}

export function PlanAnswer({ plan, nowMs }: { plan: ServedPlan; nowMs: number }) {
  const answer = answerOf(plan.document, plan.exaltPerDivine);
  const start = chosenStart(plan.document);
  return (
    <section aria-label="what to do" className="space-y-4 rounded-lg border border-line bg-surface/60 p-3 sm:p-4">
      <Verdict plan={plan} nowMs={nowMs} answer={answer} />
      <BuyingNote plan={plan} nowMs={nowMs} prices headlined={answer.tone === "buy"} />
      {/* the money and the risk come before the thing to buy */}
      {start && <PlanStats plan={plan} start={start} />}
      <CheaperStart plan={plan} />
      {start && <Items plan={plan} start={start} tone={answer.tone} />}
    </section>
  );
}
