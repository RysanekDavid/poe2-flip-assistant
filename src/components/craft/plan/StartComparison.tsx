"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { chosenStart, type DocStart } from "./answerModel";
import { budgetText, money, percent, signedMoney } from "./money";
import { byNet, fitOf, losesMoney, needOf, shortLabel, whyNot, type Fit } from "./startChoice";

/** Every start in a few numbers, with the reason it is not the one the plan takes. */

const FIT: Record<Fit, { text: string; tone: string }> = {
  fits: { text: "covered", tone: "text-emerald-300" },
  tight: { text: "tight", tone: "text-amber-300" },
  "too-expensive": { text: "too dear", tone: "text-neutral-400" },
  unknown: { text: "unknown", tone: "text-neutral-400" },
};

const COLUMNS = {
  sell: "sm:grid-cols-[minmax(0,2.2fr)_repeat(4,minmax(0,1fr))_minmax(0,2fr)]",
  goal: "sm:grid-cols-[minmax(0,2.2fr)_repeat(3,minmax(0,1fr))_minmax(0,2fr)]",
} as const;

/** A labelled cell: the label shows on a phone, where there is no header row. */
function Cell({ label, children, tone = "text-neutral-200" }: { label: string; children: React.ReactNode; tone?: string }) {
  return (
    <span role="cell" className={`tabular-nums ${tone}`}>
      <span className="mr-1 text-xs text-neutral-400 sm:sr-only">{label}</span>
      {children}
    </span>
  );
}

function Row({ start, chosen, plan, budgetDiv }: { start: DocStart; chosen: DocStart | null; plan: ServedPlan; budgetDiv: number | null }) {
  const ex = plan.exaltPerDivine;
  const planned = start.id === chosen?.id;
  const { mode } = plan.document;
  const fit = budgetDiv === null ? null : FIT[fitOf(start, budgetDiv)];
  const result = start.net === null ? "unknown" : mode === "sell" ? signedMoney(start.net, ex) : money(-start.net, ex);
  return (
    <div role="row" className={`grid grid-cols-2 gap-x-3 gap-y-0.5 rounded-md border px-2.5 py-1.5 text-sm ${COLUMNS[mode]} ${planned ? "border-amber-400/60 bg-amber-400/5" : "border-line"}`}>
      <span role="rowheader" className="col-span-2 text-neutral-100 first-letter:uppercase sm:col-span-1">
        {shortLabel(start)}
        {fit && <span className={`ml-2 text-xs ${fit.tone}`}>{fit.text}</span>}
        <span className="block text-xs text-neutral-400">{start.base}</span>
      </span>
      <Cell label={start.owned ? "worth" : "base"}>{money(start.price.value, ex)}</Cell>
      <Cell label="to bring">{start.owned ? "not known" : budgetText(needOf(start), ex)}</Cell>
      <Cell label={mode === "sell" ? "per base" : "cost"} tone={mode === "sell" && start.net !== null && start.net <= 0 ? "text-red-300" : "text-neutral-200"}>
        {result}
      </Cell>
      {mode === "sell" && <Cell label="first sale loses">{start.noProfitChance === undefined ? "not known" : percent(start.noProfitChance)}</Cell>}
      <span role="cell" className={`col-span-2 text-xs sm:col-span-1 sm:text-sm ${planned ? "text-amber-200" : "text-neutral-400"}`}>
        {planned ? "the plan" : whyNot(start, chosen, mode, ex)}
      </span>
    </div>
  );
}

function Head({ sell }: { sell: boolean }) {
  return (
    <div role="row" className={`sr-only gap-x-3 px-2.5 text-xs text-neutral-400 sm:not-sr-only sm:grid ${COLUMNS[sell ? "sell" : "goal"]}`}>
      <span role="columnheader">Start</span>
      <span role="columnheader">Base costs</span>
      <span role="columnheader">Enough 8 in 10</span>
      <span role="columnheader">{sell ? "Profit per base" : "Cost of the item"}</span>
      {sell && <span role="columnheader">First sale loses</span>}
      <span role="columnheader">Why not this one</span>
    </div>
  );
}

function Table({ label, starts, ...row }: { label: string; starts: readonly DocStart[] } & Omit<Parameters<typeof Row>[0], "start">) {
  return (
    <div role="table" aria-label={label} className="space-y-1">
      <Head sell={row.plan.document.mode === "sell"} />
      {starts.map((s) => (
        <Row key={s.id} start={s} {...row} />
      ))}
    </div>
  );
}

export function StartComparison({ plan, budgetDiv }: { plan: ServedPlan; budgetDiv: number | null }) {
  const [showLosers, setShowLosers] = useState(false);
  const { starts, mode } = plan.document;
  const chosen = chosenStart(plan.document);
  // the plan's own start stays in sight even when it loses: the verdict is about it
  const folded = (s: DocStart): boolean => losesMoney(s, mode) && s.id !== chosen?.id;
  // a goal keeps the plan's own order, which weighs time as well as money
  const sorted = mode === "sell" ? byNet(starts) : [...starts];
  const losers = sorted.filter(folded);
  const row = { chosen, plan, budgetDiv };
  return (
    <section aria-label="other ways to start" className="space-y-2">
      <h3 className="text-lg font-semibold text-neutral-100">Other starts</h3>
      <Table label={mode === "sell" ? "starts, most profit per base first" : "starts, the plan's order"} starts={sorted.filter((s) => !folded(s))} {...row} />
      {losers.length > 0 && (
        <>
          <button type="button" aria-expanded={showLosers} onClick={() => setShowLosers((v) => !v)} className="inline-flex items-center gap-1.5 rounded text-sm text-neutral-400 hover:text-neutral-100">
            <ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${showLosers ? "" : "-rotate-90"}`} />
            {losers.length} {losers.length === 1 ? "start loses" : "starts lose"} money
          </button>
          {showLosers && <Table label="starts that lose money" starts={losers} {...row} />}
        </>
      )}
    </section>
  );
}
