"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { InfoTip } from "../../ui/Tooltip";
import { chosenStart } from "./answerModel";
import { assumedUsed } from "./assumedModel";
import { contextOf } from "./docItemView";
import { lastBases, steplessShare, strayText } from "./figures";
import { OddsNote } from "./OddsNote";
import { PlanStepCard } from "./PlanStepCard";
import { recipeOf } from "./recipeModel";
import { oneIn } from "./riskModel";
import { stepList, type NumberedStep } from "./stepModel";

/** Every situation of the plan's start, common ones in order, rare ones folded away. */

export const stepAnchor = (n: number): string => `craft-plan-step-${n}`;

/** A plan has up to a thousand rare situations, too many to draw at once on a phone. */
const RARE_PAGE = 50;

/** Which steps are open, and a jump that opens its target before moving focus to it. */
function useOpenSteps(first: number | undefined, rareFrom: number) {
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set(first === undefined ? [] : [first]));
  const [rareOpen, setRareOpen] = useState(false);
  const [rareShown, setRareShown] = useState(RARE_PAGE);
  const target = useRef<number | null>(null);
  useEffect(() => {
    if (target.current === null) return;
    const el = document.getElementById(stepAnchor(target.current));
    target.current = null;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    el?.querySelector("button")?.focus({ preventScroll: true });
  });
  const toggle = (n: number): void => setOpen((s) => new Set(s.has(n) ? [...s].filter((x) => x !== n) : [...s, n]));
  const jump = (n: number): void => {
    target.current = n;
    if (n >= rareFrom) {
      setRareOpen(true);
      setRareShown((shown) => Math.max(shown, n - rareFrom + 1));
    }
    setOpen((s) => new Set([...s, n]));
  };
  return { open, toggle, jump, rareOpen, rareShown, toggleRare: () => setRareOpen((v) => !v), showMore: () => setRareShown((shown) => shown + RARE_PAGE) };
}

/** A share of bases this small is not worth a warning. */
const GAP_WORTH_SAYING = 0.02;

/** For documents without the engine's own figure: what the page can follow through the leads. */
function estimatedGap(solved: NonNullable<ServedPlan["document"]["plan"]>): string | null {
  const share = steplessShare(solved);
  if (share === null || share < GAP_WORTH_SAYING) return null;
  if (share <= 0.1) return "Up to about 1 base in 10 reaches a situation this plan has no step for.";
  const often = oneIn(share);
  return `About ${often} bases ${often.startsWith("1 ") ? "reaches" : "reach"} a situation this plan has no step for.`;
}

/** How to follow the list, and what to do when the item matches nothing on it. */
function HowToFollow({ plan }: { plan: ServedPlan }) {
  const solved = plan.document.plan!;
  if (!solved.steps.some((s) => s.group)) return null;
  const gap = solved.strayShare === undefined && solved.strayPerItem === undefined ? estimatedGap(solved) : strayText(plan.document);
  return (
    <div className="space-y-1 text-sm text-neutral-300">
      <OddsNote doc={plan.document} />
      <p>Start at step 1. After each use, find the line that matches your item: it names the next step. Stop only at a step marked “stop”.</p>
      {plan.document.mode === "goal" && (
        <p>A wanted mod is one on the item to aim for, at that tier or better; tap it there to see the least roll. A lower tier of the same mod counts as unwanted.</p>
      )}
      {gap && <p className="text-amber-200">{gap} Set that item aside and start a new base: the plan has not judged whether it is worth saving.</p>}
    </div>
  );
}

/** The list's title, with what the price and the share on a step mean. */
function Heading({ plan, label }: { plan: ServedPlan; label: string }) {
  const perBase = plan.document.plan?.steps.some((s) => s.reachedPerBase !== undefined);
  return (
    <h3 className="text-lg font-semibold text-neutral-100">
      <span className="text-sm font-normal text-neutral-400">From the {label}</span>{" "}
      <InfoTip
        label="About the step numbers"
        align="start"
        tip={
          perBase
            ? "The price on a step is one use, on average. The share is how many of all the bases you start come past it, the ones given up later included."
            : `The price on a step is one use, on average. The share is how many ${lastBases(plan.document).slice(3)} went through it; bases dropped on the way are not counted.`
        }
      />
    </h3>
  );
}

export function AllSituations({ plan }: { plan: ServedPlan }) {
  const solved = plan.document.plan;
  const start = chosenStart(plan.document);
  const list = solved ? stepList(solved) : null;
  const state = useOpenSteps(list?.route[0]?.n, (list ? list.route.length + list.branches.length : 0) + 1);
  if (!list || !start) return null;
  const context = contextOf(plan.document, start);
  const card = ({ n, step }: NumberedStep) => (
    <PlanStepCard
      key={step.id}
      id={stepAnchor(n)}
      n={n}
      step={step}
      plan={plan}
      context={context}
      numberOf={list.numberOf}
      open={state.open.has(n)}
      onToggle={() => state.toggle(n)}
      onJump={state.jump}
    />
  );
  return (
    <div className="space-y-2">
      <Heading plan={plan} label={start.label} />
      <HowToFollow plan={plan} />
      <p className="rounded-md border border-line bg-surface/60 px-3 py-2 text-sm leading-6 text-neutral-100">
        <span className="mr-2 text-xs uppercase tracking-wide text-neutral-400">When the rolls go well</span>
        {recipeOf(list.route, plan.document.mode, assumedUsed(plan.document))}
      </p>
      <ol aria-label="when the rolls go well" className="space-y-2">{list.route.map(card)}</ol>
      {list.branches.length > 0 && (
        <>
          <h4 className="pt-2 text-sm font-semibold text-neutral-200">When a roll goes another way</h4>
          <ol aria-label="other situations" className="space-y-2">{list.branches.map(card)}</ol>
        </>
      )}
      {list.rare.length > 0 && (
        <>
          <button type="button" aria-expanded={state.rareOpen} onClick={state.toggleRare} className="inline-flex items-center gap-1.5 rounded text-sm text-neutral-400 hover:text-neutral-100">
            <ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${state.rareOpen ? "" : "-rotate-90"}`} />
            {list.rare.length} rarer {list.rare.length === 1 ? "situation" : "situations"}
          </button>
          {state.rareOpen && <ol className="space-y-2">{list.rare.slice(0, state.rareShown).map(card)}</ol>}
          {state.rareOpen && list.rare.length > state.rareShown && (
            <button type="button" onClick={state.showMore} className="min-h-11 rounded-md border border-line px-4 text-sm text-neutral-200 hover:border-neutral-500">
              Show {Math.min(RARE_PAGE, list.rare.length - state.rareShown)} more
            </button>
          )}
        </>
      )}
    </div>
  );
}
