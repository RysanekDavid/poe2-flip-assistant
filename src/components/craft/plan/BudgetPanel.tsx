import type { ServedPlan } from "../../../lib/craftPlanContract";
import { BudgetControl } from "../cost/BudgetControl";
import type { CraftBudget } from "../cost/useCraftBudget";
import { chosenStart } from "./answerModel";
import { adviceOf } from "./buyingModel";
import { about, budgetText, money, signedMoney } from "./money";
import { basesFor, RISK_TONE, riskOf } from "./riskModel";
import { fitOf, losesMoney, needOf, pickForBudget, type BudgetPick } from "./startChoice";
import { TradeSearch } from "./TradeSearch";

/** The player's money against the starts: how many it covers and the best one for it. */

const HELP = {
  sell: "compared with the money that is enough to reach a sale 8 times in 10",
  goal: "compared with the money that is enough to get the item 8 times in 10",
} as const;

function Pick({ pick, plan, budgetDiv }: { pick: BudgetPick; plan: ServedPlan; budgetDiv: number }) {
  const ex = plan.exaltPerDivine;
  if (pick.kind === "none") return <p className="text-sm text-neutral-200">{pick.reason}</p>;
  const { start, hasSteps } = pick;
  const own = chosenStart(plan.document);
  const bases = basesFor(plan.document, start, budgetDiv, ex);
  const risk = riskOf(plan.document, start);
  return (
    <div className="space-y-1 text-sm">
      <p className="text-neutral-100">
        Best for this money: <strong>{start.label}</strong>, {about(start.price.value, ex)}.
      </p>
      <p className="text-neutral-400">
        {budgetText(needOf(start), ex)} is enough 8 times in 10
        {start.net !== null && (plan.document.mode === "sell" ? ` · ${signedMoney(start.net, ex)} per base on average` : ` · costs ${money(-start.net, ex)} on average`)}
      </p>
      {bases && <p className="text-neutral-400">{bases}</p>}
      {risk && <p className={RISK_TONE[risk.tone]}>{risk.text}</p>}
      <TradeSearch url={plan.links[start.id]} />
      {!hasSteps && <p className="text-amber-300">The steps below are for the {own?.label ?? "plan's own start"}; this plan has no steps for your pick.</p>}
    </div>
  );
}

export function BudgetPanel({ plan, budget }: { plan: ServedPlan; budget: CraftBudget }) {
  const { starts } = plan.document;
  const { budgetDiv } = budget;
  const worth = starts.filter((s) => !losesMoney(s, plan.document.mode));
  const covered = budgetDiv === null ? 0 : worth.filter((s) => fitOf(s, budgetDiv) === "fits").length;
  const advice = adviceOf(plan.document, plan.exaltPerDivine);
  return (
    <section aria-label="what your budget allows" className="space-y-2 rounded-lg border border-line bg-surface/60 p-3 sm:p-4">
      <BudgetControl budget={budget} help={HELP[plan.document.mode]} />
      {/* more money does not make the craft the better buy, so this stands above every pick */}
      {advice?.kind === "buy" && (
        <p className="text-sm font-semibold text-sky-200">
          Buy instead of crafting, as said above. The budget below is for crafting anyway.
        </p>
      )}
      <div aria-live="polite">
        {budgetDiv === null ? (
          <p className="text-sm text-neutral-400">Type what you have to see which starts it covers.</p>
        ) : (
          <>
            <Pick pick={pickForBudget(plan.document, budgetDiv, plan.exaltPerDivine)} plan={plan} budgetDiv={budgetDiv} />
            <p className="mt-1 text-xs text-neutral-400">
              {covered} of {worth.length} starts{plan.document.mode === "sell" && " that do not lose money"} are covered; the list under the steps marks them.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
