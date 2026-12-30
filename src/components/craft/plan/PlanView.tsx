"use client";

import type { ServedPlan } from "../../../lib/craftPlanContract";
import { useCraftBudget } from "../cost/useCraftBudget";
import { BudgetPanel } from "./BudgetPanel";
import { reliesOnResale } from "./goalModel";
import { HowSure } from "./HowSure";
import { PlanAnswer } from "./PlanAnswer";
import { PlanSteps } from "./PlanSteps";
import { PlanWarnings } from "./PlanWarnings";
import { ShoppingList } from "./ShoppingList";
import { StartComparison } from "./StartComparison";

/** One plan, top to bottom: the answer, the budget, the steps, the other starts and the caveats. */
function Refused() {
  return (
    <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">
      This plan is not shown. Its cost counts on selling the items that fail, and nobody can promise those sales.
    </p>
  );
}

export function PlanView(props: { plan: ServedPlan; currentLeague: string; nowMs: number }) {
  return reliesOnResale(props.plan.document) ? <Refused /> : <Shown {...props} />;
}

function Shown({ plan, currentLeague, nowMs }: { plan: ServedPlan; currentLeague: string; nowMs: number }) {
  const budget = useCraftBudget(plan.chaosPerDivine);
  return (
    <div className="space-y-4">
      <PlanWarnings plan={plan} currentLeague={currentLeague} nowMs={nowMs} />
      <PlanAnswer plan={plan} nowMs={nowMs} />
      <BudgetPanel plan={plan} budget={budget} />
      <ShoppingList plan={plan} />
      <PlanSteps plan={plan} />
      <StartComparison plan={plan} budgetDiv={budget.budgetDiv} />
      <HowSure plan={plan} nowMs={nowMs} />
    </div>
  );
}
