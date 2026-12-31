"use client";

import { forwardRef } from "react";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { ageText, planAge } from "./ageModel";
import { ChoiceCard } from "./ChoiceCard";
import { grouped } from "./choiceModel";
import { OddsNote } from "./OddsNote";

/** The first decision: a bow to sell, or one to use, and which. */

interface Props {
  plans: readonly ServedPlan[];
  currentLeague: string;
  nowMs: number;
  onChoose: (file: string) => void;
}

function Group({ title, plans, ...props }: Omit<Props, "plans"> & { title: string; plans: readonly ServedPlan[] }) {
  if (plans.length === 0) return null;
  // a lone card in a three-column grid would leave two thirds of the row empty
  const wide = plans.length === 1;
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="text-lg font-semibold text-neutral-100">{title}</h3>
      <div className={wide ? "grid" : "grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3"}>
        {plans.map((plan) => (
          <ChoiceCard key={plan.file} plan={plan} nowMs={props.nowMs} currentLeague={props.currentLeague} wide={wide} onChoose={() => props.onChoose(plan.file)} />
        ))}
      </div>
    </section>
  );
}

export const PlanChooser = forwardRef<HTMLHeadingElement, Props>(function PlanChooser({ plans, ...props }, ref) {
  const { sell, use } = grouped(plans);
  const oldest = Math.max(...plans.map((p) => planAge(p.document, props.nowMs, p.leagueStartMs).oldestMs));
  return (
    <div className="space-y-4">
      <div>
        <h2 ref={ref} tabIndex={-1} className="text-xl font-semibold text-neutral-100">
          Which bow do you want?
        </h2>
        <p className="text-sm text-neutral-400">Prices are what sellers ask, not what buyers paid. Oldest price here: {ageText(oldest)}.</p>
        {plans[0] && <OddsNote doc={plans[0].document} />}
      </div>
      <Group title="A bow to sell" plans={sell} {...props} />
      <Group title="A bow to use yourself" plans={use} {...props} />
    </div>
  );
});
