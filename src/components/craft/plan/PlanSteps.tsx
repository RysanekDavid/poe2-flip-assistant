import type { ServedPlan } from "../../../lib/craftPlanContract";
import { Panel } from "../../ui/Panel";
import { AllSituations } from "./AllSituations";
import { chosenStart } from "./answerModel";
import { FollowAlong } from "./follow/FollowAlong";

/** The craft itself: followed one card at a time, with the whole list folded below. */
export function PlanSteps({ plan }: { plan: ServedPlan }) {
  const start = chosenStart(plan.document);
  if (!plan.document.plan || !start) {
    return <p className="text-sm text-neutral-400">No steps: no start has a price, so there is nothing to plan yet.</p>;
  }
  const { id, createdAt } = plan.document;
  return (
    <section aria-label="the craft, step by step" className="space-y-2">
      <h3 className="text-lg font-semibold text-neutral-100">Follow along</h3>
      {/* keyed so that a saved walk is never read over another plan's */}
      <FollowAlong key={`${id}:${createdAt}`} plan={plan} start={start} />
      <Panel title="All situations" collapsible defaultOpen={false}>
        <AllSituations plan={plan} />
      </Panel>
    </section>
  );
}
