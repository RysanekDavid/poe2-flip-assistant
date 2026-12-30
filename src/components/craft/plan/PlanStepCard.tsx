"use client";

import { ChevronDown, Coins, Eye, Hammer, Hand, Sparkles } from "lucide-react";
import type { DocStep } from "../../../core/craft/engine/planDocument";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { ItemArt } from "../../ui/ItemArt";
import { assumedUsed, unsteady } from "./assumedModel";
import type { ItemContext } from "./docItemView";
import { lastBases } from "./figures";
import { about, money, percent } from "./money";
import { ruleText } from "./plainNames";
import { StepBody } from "./StepBody";
import { itemSummary, stepTitle } from "./stepModel";

/** One step's header: the currency, its cost and how often it comes up. A stop looks like a stop. */

export interface StepCardProps {
  id: string;
  n: number;
  step: DocStep;
  plan: ServedPlan;
  context: ItemContext;
  numberOf: ReadonlyMap<string, number>;
  open: boolean;
  onToggle: () => void;
  onJump: (n: number) => void;
}

const BOX = "flex h-10 w-10 shrink-0 items-center justify-center rounded-md border";

/** The currency you hold; the bench and the Well have no item, so they get a sign. */
function Materials({ step, icons }: { step: DocStep; icons: Record<string, string> }) {
  if (!step.action) {
    const Icon = step.stop === "sell" || step.stop === "new-base" ? Coins : Hand;
    return (
      <span className={`${BOX} border-emerald-600/50 bg-emerald-950/40 text-emerald-300`}>
        <Icon aria-hidden className="h-5 w-5" />
      </span>
    );
  }
  if (step.action.materials.length === 0) {
    const Icon = step.action.kind === "reveal" ? Eye : Hammer;
    return (
      <span className={`${BOX} border-neutral-800 bg-neutral-950 text-neutral-300`}>
        <Icon aria-hidden className="h-5 w-5" />
      </span>
    );
  }
  return (
    <span className="flex shrink-0 gap-1">
      {step.action.materials.map((m, i) => (
        <span key={`${m.id}-${i}`} className={`${BOX} border-neutral-800 bg-neutral-950`}>
          {icons[m.id] ? <ItemArt src={icons[m.id]!} size={8} /> : <Sparkles aria-hidden className="h-5 w-5 text-neutral-400" />}
        </span>
      ))}
    </span>
  );
}

/** A stop says what the item brings; a craft step says what one use costs. */
function Money({ step, plan }: { step: DocStep; plan: ServedPlan }) {
  const ex = plan.exaltPerDivine;
  if (!step.action) {
    // a goal is not sold, and the figure prices an item without everything the goal asks of it
    const sells = plan.document.mode === "sell" && (step.stop === "sell" || step.stop === "new-base");
    // already after the share a sale is assumed to bring, so it is what you get, not what to ask
    return sells ? <span className="text-sm font-semibold tabular-nums text-emerald-300">{step.sellNow === null ? "price unknown" : `sells for ${about(step.sellNow, ex)}`}</span> : null;
  }
  const { materials, cost } = step.action;
  if (materials.some((m) => m.price === null)) return <span className="text-sm text-neutral-400">cost partly unknown</span>;
  if (cost === 0) return <span className="text-sm text-neutral-400">free</span>;
  const guessed = assumedUsed(plan.document).filter((a) => materials.some((m) => m.id === a.id));
  return (
    <span className="text-sm tabular-nums text-neutral-200">
      {money(cost, ex)}
      {/* a reveal itself is free: what it costs on average is the reroll omen */}
      {step.action.kind === "reveal" && <span className="ml-1 text-xs text-neutral-400">rerolls</span>}
      {guessed.length > 0 && <span className={`ml-1 text-xs ${unsteady(guessed).length > 0 ? "text-amber-300" : "text-neutral-400"}`}>price guess</span>}
    </span>
  );
}

export function PlanStepCard(props: StepCardProps) {
  const { id, n, step, plan, open, onToggle } = props;
  const stop = step.action === null;
  const bodyId = `${id}-body`;
  return (
    <li id={id} className={`scroll-mt-[calc(var(--shell-h,0px)+0.5rem)] rounded-lg border bg-surface/60 ${stop ? "border-emerald-600/50" : "border-line"}`}>
      <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={onToggle} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg p-2.5 text-left hover:bg-white/5 sm:flex-nowrap sm:p-3">
        <span className="w-6 shrink-0 text-center text-sm font-semibold tabular-nums text-amber-200">{n}</span>
        <Materials step={step} icons={plan.icons} />
        {/* a phone has no room beside the icons, so the name takes its own line under them */}
        <span className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-40">
          {stop && <span className="mr-2 rounded border border-emerald-500/60 px-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-300">stop</span>}
          <span className="text-sm font-medium text-neutral-100 sm:text-base">{stepTitle(step, plan.document.mode)}</span>
          {/* when it applies, so a closed list can be matched against the game */}
          <span className="block text-xs text-neutral-400">{step.group ? ruleText(step.group.rule) : itemSummary(step.item, props.context.floor)}</span>
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-3">
          <span className="text-right">
            <Money step={step} plan={plan} />
            <span className="block text-xs text-neutral-400">
              {step.reachedPerBase === undefined ? `${percent(step.reached)} ${lastBases(plan.document)}` : `${percent(step.reachedPerBase)} of bases`}
            </span>
          </span>
          <ChevronDown aria-hidden className={`h-4 w-4 text-neutral-400 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      <div id={bodyId} hidden={!open}>
        {open && <StepBody {...props} />}
      </div>
    </li>
  );
}
