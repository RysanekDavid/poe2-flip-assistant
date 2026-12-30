"use client";

import { useEffect, useRef, type RefObject } from "react";
import { ArrowLeft } from "lucide-react";
import { z } from "zod/v3";
import type { CraftPlansResponse, ServedPlan } from "../../../lib/craftPlanContract";
import { TAB_ICONS } from "../../shell/tabIcons";
import { PanelLoading } from "../../shell/PanelLoading";
import { Button } from "../../ui/Button";
import { ComputedLeague } from "../../ui/ComputedLeague";
import { PageHeader } from "../../ui/PageHeader";
import { usePersistedChoice } from "../../ui/usePersistedChoice";
import { PlannerNotice } from "../PlannerNotice";
import { planName } from "./choiceModel";
import { PlanChooser } from "./PlanChooser";
import { PlanView } from "./PlanView";
import { usePlanDetail, usePlans } from "./usePlans";

/** The Craft plan screen: finished plan documents when there are any, else the planner's notice. */

function Broken({ broken, state }: Pick<CraftPlansResponse, "broken" | "state">) {
  if (state === "no-folder") {
    return (
      <p role="alert" className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">
        The craft plan folder set for this server does not exist, so no plan can be shown.
      </p>
    );
  }
  if (broken.length === 0) return null;
  return (
    <ul role="alert" className="space-y-1 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">
      {broken.map((b) => (
        <li key={b.file} className="break-words">
          Not shown: {b.file} {b.reason}.
        </li>
      ))}
    </ul>
  );
}

function LoadFailed({ what, error, onRetry }: { what: string; error: string; onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-2">
      <p className="text-sm text-bad">
        {what} could not be loaded: {error}.
      </p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  );
}

/** The chosen plan, fetched whole; the list only carries what the first screen says about it. */
function Fetched({ file, ...props }: { file: string; currentLeague: string; nowMs: number }) {
  const { data, error, retry } = usePlanDetail(file);
  if (error) return <LoadFailed what="This plan" error={error} onRetry={retry} />;
  return data ? <PlanView key={`${data.file}-${data.document.createdAt}`} plan={data} {...props} /> : <PanelLoading />;
}

const choiceSchema = z.string().nullable();

/** The chosen plan's file, kept in the browser, and focus on the new screen after a press. */
function useChoice(plans: readonly ServedPlan[]) {
  const [file, setFile] = usePersistedChoice<string | null>("craft-plan-choice", choiceSchema, null);
  const heading = useRef<HTMLHeadingElement>(null);
  // only a press moves focus: a choice read back from storage must not pull the page down
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    heading.current?.focus();
  }, [file]);
  const choose = (next: string | null): void => {
    pressed.current = true;
    setFile(next);
  };
  const only = plans.length === 1 ? plans[0] : undefined;
  // a choice whose plan is gone falls back to the first screen
  return { plan: only ?? plans.find((p) => p.file === file), single: only !== undefined, heading, choose };
}

function Chosen({ plan, heading, onBack, ...props }: { plan: ServedPlan; currentLeague: string; nowMs: number; heading: RefObject<HTMLHeadingElement | null>; onBack: (() => void) | null }) {
  const { head, detail } = planName(plan.document);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {onBack && (
          <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line px-3 text-sm text-neutral-200 hover:border-neutral-500">
            <ArrowLeft aria-hidden className="h-4 w-4" />
            Choose another bow
          </button>
        )}
        <h2 ref={heading} tabIndex={-1} className="min-w-0 text-base font-semibold text-neutral-100">
          {head}
          {detail && <span className="font-normal text-neutral-400">: {detail}</span>}
        </h2>
      </div>
      {/* keyed so open steps and the shown result never carry over to another plan */}
      {plan.whole ? <PlanView key={`${plan.file}-${plan.document.createdAt}`} plan={plan} {...props} /> : <Fetched key={plan.file} file={plan.file} {...props} />}
    </>
  );
}

export function PlanScreen({ data, nowMs }: { data: CraftPlansResponse; nowMs: number }) {
  const { plan, single, heading, choose } = useChoice(data.plans);
  const [first] = data.plans;
  if (!first) {
    return (
      <div className="space-y-3">
        <Broken broken={data.broken} state={data.state} />
        <PlannerNotice />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <PageHeader
        title="Craft plan"
        purpose="What to buy, how to craft it and what to expect."
        art={TAB_ICONS.craft.src}
        action={<ComputedLeague league={(plan ?? first).document.league} />}
      />
      <Broken broken={data.broken} state={data.state} />
      {plan ? (
        <Chosen plan={plan} heading={heading} onBack={single ? null : () => choose(null)} currentLeague={data.currentLeague} nowMs={nowMs} />
      ) : (
        <PlanChooser ref={heading} plans={data.plans} currentLeague={data.currentLeague} nowMs={nowMs} onChoose={choose} />
      )}
    </div>
  );
}

export function CraftPlanPage() {
  const { data, error, configured, retry } = usePlans();
  if (error) {
    return (
      <div className="space-y-3">
        <LoadFailed what="The craft plans" error={error} onRetry={retry} />
        {/* a server with plans has not turned its planner off just because one call failed */}
        {!configured && <PlannerNotice />}
      </div>
    );
  }
  return data ? <PlanScreen data={data} nowMs={Date.now()} /> : <PanelLoading />;
}
