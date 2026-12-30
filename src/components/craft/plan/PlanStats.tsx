import type { ReactNode } from "react";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { InfoTip } from "../../ui/Tooltip";
import type { DocStart } from "./answerModel";
import { boughtFloor } from "./boughtFloor";
import { basesText } from "./choiceModel";
import { baseShares, itemWord, supplyText } from "./figures";
import { duration } from "./goalModel";
import { askingText, budgetText, money, percent, signedMoney } from "./money";
import { RISK_TONE, riskOf, saferNeeds, saferStart } from "./riskModel";
import { itemSummary } from "./stepModel";

/** Under the answer, only what decides it: what it costs, what you get and how risky it is. */

function Stat({ label, tip, value, sub, tone = "text-neutral-100" }: { label: string; tip: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  return (
    <div className="min-w-0 rounded-md border border-line bg-neutral-950/60 px-3 py-2">
      <dt className="flex items-center gap-1 text-xs text-neutral-400">
        {label}
        <InfoTip tip={tip} label={`About: ${label}`} align="start" />
      </dt>
      <dd className={`text-lg font-semibold tabular-nums ${tone}`}>{value}</dd>
      {sub && <dd className="text-xs text-neutral-400">{sub}</dd>}
    </div>
  );
}

interface Props {
  plan: ServedPlan;
  start: DocStart;
}

function CostStat({ plan, start }: Props) {
  const ex = plan.exaltPerDivine;
  if (start.owned && start.ownItem) {
    const { untilFinished, givenUp } = start.ownItem;
    return (
      <Stat
        label="Money still needed"
        tip="Average money until you have the item, bases bought after giving yours up included. What your item is worth is not in it."
        value={money(untilFinished, ex)}
        sub={`on average · yours is given up ${percent(givenUp)} of the time`}
      />
    );
  }
  if (start.owned) {
    return <Stat label="Money to bring" tip="The plan's figure ends where the item is given up, so it would not be enough to count on." value="not known" sub="each step shows what one use costs" />;
  }
  const needed = start.moneyNeeded;
  const until = plan.document.mode === "sell" ? "the first sale" : "you have the item";
  return (
    <Stat
      label="Money to bring"
      tip={`Bases and materials until ${until}. Luck decides how much: this covers eight runs of ten.`}
      value={needed ? budgetText(needed.eightInTen, ex) : "unknown"}
      sub={needed && `enough 8 times in 10 · ${money(needed.mean, ex)} on average`}
    />
  );
}

/** Profit and how often it is missed, in one box: neither means anything without the other. */
function GainStat({ plan, start }: Props) {
  const ex = plan.exaltPerDivine;
  const tone = start.net === null ? "text-neutral-100" : start.net > 0 ? "text-emerald-300" : "text-red-300";
  const risk = riskOf(plan.document, start);
  const sale = start.owned ? undefined : start.result?.mean;
  const shares = baseShares(start);
  return (
    <Stat
      label={start.owned ? "Gain over selling it now" : "Profit per base, on average"}
      tip={start.owned ? "What crafting adds, on average, over selling the item as it is." : "Over many bases, the dropped ones included, with sales at the assumed share of the asking price."}
      value={signedMoney(start.net, ex)}
      tone={tone}
      sub={
        <>
          {sale !== undefined && <span className="block">{signedMoney(sale, ex)} per sale, on average</span>}
          {risk && <span className={`block text-sm font-medium ${RISK_TONE[risk.tone]}`}>{risk.text}</span>}
          {shares && <span className="block">About {percent(shares.dropped)} of bases are dropped for nothing.</span>}
        </>
      }
    />
  );
}

/** How long it takes, and how far the bases on the market go. */
function SupplyStat({ plan, start }: Props) {
  const supply = supplyText(start, plan.exaltPerDivine);
  const seconds = start.secondsPerItem;
  if (!supply && seconds === undefined) return null;
  return (
    <Stat
      label="Your time, up to the first sale"
      tip="Using currency, buying bases and listing, on average. Waiting for a buyer is not in it."
      value={seconds === undefined ? "unknown" : `about ${duration(seconds)}`}
      sub={supply}
    />
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex justify-between gap-3">
      <span>{label}</span>
      <span className="shrink-0 tabular-nums text-neutral-200">{value}</span>
    </li>
  );
}

/** The numbers behind the three above, for whoever wants them. */
function SaleDetails({ plan, start }: Props) {
  const ex = plan.exaltPerDivine;
  const solved = plan.document.plan;
  const shares = baseShares(start);
  const safer = saferStart(plan.document, start);
  const miss = solved?.typicalMiss ?? null;
  const range = start.result;
  const word = itemWord(plan.document);
  return (
    <details className="rounded-md border border-line bg-neutral-950/60 px-3 py-2 text-xs text-neutral-400">
      <summary className="cursor-pointer text-neutral-300 hover:text-neutral-100">More numbers</summary>
      <ul className="mt-1.5 space-y-1">
        {range && !start.owned && <Line label="First sale, on average" value={signedMoney(range.mean, ex)} />}
        {range && !start.owned && <Line label="First sale, 8 in 10" value={`${signedMoney(range.low, ex)} to ${signedMoney(range.high, ex)}`} />}
        {shares ? (
          <>
            <Line label="Bases that end usable" value={percent(shares.usable)} />
            <Line label="Bases sold unfinished" value={percent(shares.unfinished)} />
            <Line label="Bases dropped" value={percent(shares.dropped)} />
          </>
        ) : (
          solved && <Line label={`Sold ${word}s that are usable`} value={percent(solved.finished)} />
        )}
        {miss && <Line label={`An unfinished ${word} that still sells`} value={`${money(miss.sale, ex)}${askingText(miss.ask, ex)}`} />}
      </ul>
      {safer && (
        <p className="mt-1">
          Safer: the {safer.label} loses on {percent(safer.noProfitChance!)} of first sales, for {signedMoney(safer.net, ex)} a base. {saferNeeds(safer, start, ex)}
        </p>
      )}
      {miss && <p className="mt-1">That {word}: {itemSummary(miss.item, boughtFloor(plan.document))}.</p>}
    </details>
  );
}

/** What selling the failed items might do, which the cost leaves out. */
function missText(start: DocStart, exPerDiv: number | null): string {
  const bring = start.misses?.bring;
  if (bring === undefined) return "";
  return bring < 0.05 ? " Selling the failed ones would bring almost nothing back." : ` Selling the failed ones might bring back about ${money(bring, exPerDiv)}; it is not counted.`;
}

/** A named item: what it costs and how long it takes. */
function GoalStats({ plan, start }: Props) {
  const ex = plan.exaltPerDivine;
  const seconds = start.secondsPerItem;
  const bases = start.basesPerFinished;
  const shares = baseShares(start);
  const used = bases !== null && !start.owned ? basesText(bases) : null;
  const givenUp = shares ? `${percent(shares.dropped)} of bases are given up` : null;
  return (
    <>
      <Stat
        label="Cost to get the item"
        tip={
          start.misses
            ? `Average cost of bases and materials until you have it. No failed item is counted as sold.${missText(start, ex)}`
            : "Average cost of bases and materials until you have it, less the little that failed items are expected to bring."
        }
        value={start.net === null ? "unknown" : money(-start.net, ex)}
        sub="on average"
      />
      <CostStat plan={plan} start={start} />
      {seconds !== undefined && (
        <Stat
          label="Time it takes"
          tip="Using currency, buying bases and listing, on average. Waiting for sellers is not in it."
          value={`about ${duration(seconds)}`}
          sub={[used, givenUp].filter(Boolean).join(" · ") || null}
        />
      )}
    </>
  );
}

export function PlanStats({ plan, start }: Props) {
  if (plan.document.mode === "goal") {
    return (
      <dl className="grid gap-2 sm:grid-cols-3">
        <GoalStats plan={plan} start={start} />
      </dl>
    );
  }
  return (
    <div className="space-y-2">
      <dl className="grid gap-2 sm:grid-cols-3">
        <CostStat plan={plan} start={start} />
        <GainStat plan={plan} start={start} />
        <SupplyStat plan={plan} start={start} />
      </dl>
      <SaleDetails plan={plan} start={start} />
    </div>
  );
}
