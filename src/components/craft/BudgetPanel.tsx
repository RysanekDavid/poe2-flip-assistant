"use client";

import { useMemo } from "react";
import { Wallet } from "lucide-react";
import { LIKELY_CHANCE, rankByBudget, type BudgetPick, type BudgetRanking } from "../../core/craftBudget";
import { RecipeIcon } from "../CraftTopPicks";
import { Button } from "../ui/Button";
import { Panel } from "../ui/Panel";
import { InfoTip } from "../ui/Tooltip";
import { useCraftMargins } from "./CraftMarginsContext";
import { useCraftQuotes } from "./CraftQuotesContext";
import type { RecipeQuote } from "./craftQuote";
import { evLabel, priceLabel } from "./craftView";
import { MoneyField } from "./MoneyField";
import { ConfidenceBadge } from "./NearMissLine";

const SHOWN = 5;

const LEGEND =
  "Chance = at least one hit within the attempts your budget pays for. Average profit assumes you stop at the first hit. " +
  "Hit rates are estimates, material amounts are averages and prices are asks, not sales, so a bad run can cost more. " +
  "Attempts stop at the number of bases listed. A bricked item is counted as worth nothing.";

/** Rounds down, so it never promises more than the odds give: 49.6% belongs under "risky" as 49%. */
export function chanceLabel(p: number): string {
  if (p > 0.99 && p < 1) return ">99%";
  if (p > 0 && p < 0.01) return "<1%";
  return `${Math.floor(p * 100 + 1e-9)}%`;
}

function Stat({ label, value, tone = "text-neutral-100" }: { label: string; value: string; tone?: string }) {
  return (
    <span className="w-28 shrink-0">
      <span className="block text-xs text-neutral-400">{label}</span>
      <span className={`block text-sm font-semibold tabular-nums ${tone}`}>{value}</span>
    </span>
  );
}

function PickRow({ pick, ex, onOpen }: { pick: BudgetPick<RecipeQuote>; ex: number | null; onOpen: () => void }) {
  const { row, outcome } = pick;
  const confidence = row.recipe.report?.nearMiss?.confidence;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-neutral-950/50 px-3 py-2">
      <span className="flex min-w-0 flex-1 basis-56 items-center gap-2">
        <RecipeIcon r={row.recipe} />
        <span className="truncate text-sm text-neutral-100">{row.recipe.label}</span>
        {row.own.base || row.own.sale ? (
          <span className="shrink-0 rounded border border-amber-400/40 px-1.5 text-xs text-amber-300" title="uses a price you typed in">
            your price
          </span>
        ) : (
          confidence && <ConfidenceBadge confidence={confidence} />
        )}
      </span>
      <Stat label={outcome.supplyCapped ? "every listed base" : "attempts"} value={`up to ${outcome.attempts}`} />
      <Stat label="chance of a hit" value={chanceLabel(outcome.chance)} />
      <Stat label="average profit" value={evLabel(outcome.expectedDiv, ex)} tone="text-good" />
      <Stat label="if all miss" value={`about −${priceLabel(outcome.worstDiv, ex)}`} tone="text-neutral-300" />
      <Button size="sm" onClick={onOpen}>
        Open
      </Button>
    </li>
  );
}

function PickList({ title, picks, ex, onOpen }: { title: string; picks: BudgetPick<RecipeQuote>[]; ex: number | null; onOpen: (key: string) => void }) {
  if (picks.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <h4 className="text-sm font-medium text-neutral-300">
        {title}
        {picks.length > SHOWN && <span className="text-xs font-normal text-neutral-400"> · best {SHOWN} of {picks.length}</span>}
      </h4>
      <ul className="space-y-1.5">
        {picks.slice(0, SHOWN).map((p) => (
          <PickRow key={p.row.key} pick={p} ex={ex} onOpen={() => onOpen(p.row.key)} />
        ))}
      </ul>
    </div>
  );
}

const names = (rows: readonly RecipeQuote[], why?: (q: RecipeQuote) => string): string =>
  rows.map((q) => (why ? `${q.recipe.label}: ${why(q)}` : q.recipe.label)).join(" · ");

/** Accounts for every recipe that is not offered, so a short list never looks like a bug. */
function LeftOut({ ranking, ex }: { ranking: BudgetRanking<RecipeQuote>; ex: number | null }) {
  const cheapest = ranking.overBudget[0];
  const groups = [
    { n: ranking.overBudget.length, text: cheapest ? `over budget (cheapest needs ${priceLabel(cheapest.costDiv, ex)})` : "", tip: names(ranking.overBudget.map((o) => o.row)) },
    { n: ranking.losing.length, text: "lose money on average", tip: names(ranking.losing) },
    { n: ranking.untrusted.length, text: "without reliable prices", tip: names(ranking.untrusted, (q) => q.held.join(", ")) },
    { n: ranking.unpriced.length, text: "not priced yet", tip: names(ranking.unpriced, (q) => `no ${q.missing.join(", ")}`) },
  ].filter((g) => g.n > 0);
  if (groups.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
      Not offered:
      {groups.map((g) => (
        <span key={g.text} className="inline-flex items-center gap-1 tabular-nums">
          {g.n} {g.text}
          <InfoTip tip={g.tip} label={`Recipes: ${g.text}`} />
        </span>
      ))}
    </p>
  );
}

/** An empty list has a cause, and "nobody pays" must not stand in for "we do not know". */
export function emptyText(r: Pick<BudgetRanking<unknown>, "overBudget" | "losing" | "untrusted" | "unpriced">): string {
  if (r.overBudget.length > 0) return "Every recipe that pays off costs more than this budget for one attempt.";
  if (r.untrusted.length + r.unpriced.length > r.losing.length) return "Not enough reliable prices right now to recommend a craft.";
  return "No reliably priced recipe pays off at current prices.";
}

function BudgetResult({ budgetDiv }: { budgetDiv: number }) {
  const { quotes, rates, openRecipe } = useCraftQuotes();
  const ranking = useMemo(() => rankByBudget(quotes, budgetDiv), [quotes, budgetDiv]);
  const ex = rates.exaltPerDivine;
  const none = ranking.likely.length === 0 && ranking.risky.length === 0;
  return (
    <div className="mt-3 space-y-3">
      {none && <p className="text-sm text-neutral-300">{emptyText(ranking)}</p>}
      <PickList title={`${chanceLabel(LIKELY_CHANCE)} or better chance of a hit`} picks={ranking.likely} ex={ex} onOpen={openRecipe} />
      <PickList title="Risky: most likely no hit at all" picks={ranking.risky} ex={ex} onOpen={openRecipe} />
      <LeftOut ranking={ranking} ex={ex} />
    </div>
  );
}

/** Type a budget, see which recipes it can pay for, how likely a hit is and what is lost without one. */
export function BudgetPanel() {
  const { data } = useCraftMargins();
  const { budget, budgetDiv, setBudget } = useCraftQuotes();
  if (!data) return null; // the recipe panel below reports loading and errors
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-neutral-200">
        <Wallet aria-hidden className="h-4 w-4 text-neutral-400" />
        What can I craft with
        <MoneyField value={budget} defaultUnit="chaos" onChange={setBudget} label="budget" placeholder="80" />
        <InfoTip tip={LEGEND} label="How the budget pick is computed" />
      </div>
      {budget && budgetDiv == null && (
        <p role="alert" className="mt-3 text-sm text-amber-300">
          No exchange rate for this currency right now. Enter the budget in Divine.
        </p>
      )}
      {budgetDiv != null && <BudgetResult budgetDiv={budgetDiv} />}
    </Panel>
  );
}
