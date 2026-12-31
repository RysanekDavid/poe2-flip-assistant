"use client";

import { Check, ChevronLeft, AlertTriangle, ClipboardCheck, FlaskConical } from "lucide-react";
import type { GuideStep } from "../../core/craftRecipes";
import type { RetryTarget } from "../../core/craftRetry";
import type { StepLegality } from "../../core/craftProvenance/schema";
import { LegalityChip } from "./ProvenanceChips";
import type { MatInfoFn } from "./craftView";
import type { StepItems, StepRoute } from "./recipeStates";
import { StepItemsPanel } from "./StepItemsPanel";
import { GameImg } from "../ui/GameImg";

/** Screens of an inline craft session. */
export type Screen = { kind: "shop" } | { kind: "step"; idx: number; failed: boolean; misses?: number[] } | { kind: "outcome"; brick: boolean };

/** A step screen that keeps only the misses still behind it: stepping back before one forgets it. */
function stepScreen(idx: number, misses: readonly number[], failed = false): Screen {
  const behind = misses.filter((m) => m <= idx);
  return behind.length > 0 ? { kind: "step", idx, failed, misses: behind } : { kind: "step", idx, failed };
}

/** The materials you slam in this step, front and center with live price + art. */
function StepMats({ step, matInfo }: { step: GuideStep; matInfo: MatInfoFn }) {
  if (!step.mats || step.mats.length === 0) return null;
  return (
    <div className="flex flex-wrap items-start justify-center gap-4">
      {step.mats.map((m) => {
        const { price, icon } = matInfo(m.id);
        return (
          <div key={m.id} className="flex w-24 flex-col items-center gap-1 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950">
              <GameImg src={icon} className="max-h-14 max-w-14 object-contain" fallback={<span className="text-2xl text-neutral-700">?</span>} />
            </div>
            <span className="text-xs leading-tight text-neutral-300">{m.label}</span>
            {price && <span className="text-xs text-neutral-400">{price}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** Pick targets, wallet warning, unverified badge and item-state check for one step. */
function StepNotes({ step }: { step: GuideStep }) {
  return (
    <>
      {step.unverified && (
        <p className="flex items-start gap-2 rounded-md border border-fuchsia-900/60 bg-fuchsia-950/30 p-3 text-sm text-fuchsia-200">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <span className="mr-1.5 rounded bg-fuchsia-800/70 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide">unverified</span>
            {step.unverified} Test it on a cheap base before spending real currency.
          </span>
        </p>
      )}
      {step.pick && (
        <div className="rounded-md border border-emerald-900/50 bg-emerald-950/20 p-3">
          <p className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-emerald-400">look for (best first)</p>
          <div className="flex flex-wrap justify-center gap-2">
            {step.pick.map((p, i) => (
              <span key={p} className="rounded-md border border-emerald-800/60 bg-emerald-950/40 px-2.5 py-1.5 text-sm text-emerald-200">
                <span className="mr-1.5 font-semibold text-emerald-500">{i + 1}.</span>
                {p}
              </span>
            ))}
          </div>
        </div>
      )}
      {step.warning && (
        <p className="flex items-start gap-2 rounded-md border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {step.warning}
        </p>
      )}
      {step.check && (
        <p className="flex items-start justify-center gap-2 rounded-md border border-sky-900/50 bg-sky-950/20 p-2.5 text-sm text-sky-300">
          <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <span className="font-medium">the item should now show: </span>
            {step.check}
          </span>
        </p>
      )}
    </>
  );
}

interface NavProps {
  step: GuideStep;
  idx: number;
  failed: boolean;
  misses: readonly number[];
  route: StepRoute;
  retry: RetryTarget | null;
  go: (s: Screen) => void;
  /** The preview draws a miss for this step, even where the guide has no failure note on it. */
  hasMiss: boolean;
}

const FINISH: Screen = { kind: "outcome", brick: false };
const SMALL_BUTTON = "rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-800";
const SMALL_PRIMARY = "rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-600";

const toStep = (idx: number | null, misses: readonly number[], none: Screen): Screen => (idx === null ? none : stepScreen(idx, misses));

/** The failure branch: what the guide says to do, plus a one-click jump to the step it names. */
function FailPanel({ onFail, idx, route, retry, misses, go }: Omit<NavProps, "step" | "failed" | "hasMiss"> & { onFail: string }) {
  const missed = [...misses, idx + 1];
  return (
    <div className="rounded-md border border-amber-900/60 bg-amber-950/30 p-3 text-sm text-amber-300">
      <p className="mb-2 font-medium">it failed — now what:</p>
      <p>{onFail}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {route.fix !== null && (
          <button onClick={() => go(toStep(route.fix, missed, FINISH))} className={SMALL_PRIMARY}>
            fix it: step {route.fix + 1}
            <span aria-hidden="true"> →</span>
          </button>
        )}
        {retry && (
          <button onClick={() => go(stepScreen(retry.idx, misses))} className={route.fix === null ? SMALL_PRIMARY : SMALL_BUTTON}>
            <span aria-hidden="true">↺ </span>
            {retry.idx === idx ? `redo this step (${retry.label})` : `back to ${retry.label}`}
          </button>
        )}
        <button onClick={() => go(stepScreen(idx, misses))} className={SMALL_BUTTON}>
          <span aria-hidden="true">← </span>back
        </button>
        {route.fix === null && (
          <button onClick={() => go(toStep(route.next, missed, FINISH))} className={SMALL_BUTTON}>
            continue anyway<span aria-hidden="true"> →</span>
          </button>
        )}
        <button onClick={() => go({ kind: "outcome", brick: true })} className="rounded border border-red-900/60 px-2 py-1 text-xs text-red-300 hover:bg-red-950/40">
          abort attempt (brick)
        </button>
      </div>
    </div>
  );
}

/** A reveal step's miss is often handled by the step after it. */
const MISS_WITHOUT_NOTE = "Not the roll you wanted? This step's text and the next one say what to do.";

/** The hit and miss buttons of a step whose miss has its own step name where each one leads. */
function doneLabel(route: StepRoute): string {
  if (route.next === null) return "done — finish";
  if (route.notNeeded) return `skip → step ${route.next + 1}`;
  return route.fix === null ? "done → next" : `it worked → step ${route.next + 1}`;
}

/** Done / back / failed controls, or the failure branch once "it failed" was pressed. */
function StepNav({ step, idx, failed, retry, route, go, misses, hasMiss }: NavProps) {
  const { fix } = route;
  const onFail = step.onFail ?? (hasMiss ? MISS_WITHOUT_NOTE : null);
  if (failed && onFail) return <FailPanel onFail={onFail} idx={idx} route={route} retry={retry} misses={misses} go={go} />;
  // a miss with a step of its own and no other advice goes straight there
  const miss: Screen = fix !== null && !step.onFail ? stepScreen(fix, [...misses, idx + 1]) : stepScreen(idx, misses, true);
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <button
        onClick={() => go(toStep(route.prev, misses, { kind: "shop" }))}
        className="inline-flex items-center gap-1 rounded border border-neutral-700 px-2.5 py-1.5 text-sm text-neutral-400 hover:bg-neutral-800"
      >
        <ChevronLeft className="h-4 w-4" /> back
      </button>
      <button
        onClick={() => go(toStep(route.next, misses, FINISH))}
        className="ml-auto inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-600"
      >
        <Check className="h-4 w-4" /> {doneLabel(route)}
      </button>
      {(onFail || fix !== null) && !route.notNeeded && (
        <button onClick={() => go(miss)} className="rounded-md border border-amber-800/60 px-3 py-1.5 text-sm text-amber-400 hover:bg-amber-950/30">
          ✗ {fix !== null && !step.onFail ? `it missed → step ${fix + 1}` : "it failed"}
        </button>
      )}
    </div>
  );
}

/** Says why the player is on a step that only repairs the one before it. */
function RemedyNote({ idx, misses, route, go }: Pick<NavProps, "idx" | "misses" | "route" | "go">) {
  if (route.notNeeded) {
    return (
      <div className="rounded-md border border-sky-900/50 bg-sky-950/20 p-3 text-center text-sm text-sky-200">
        <p>
          Only for when step {idx} missed. If step {idx} worked, skip this one.
        </p>
        <button onClick={() => go(stepScreen(idx, [...misses, idx]))} className={`mt-2 ${SMALL_BUTTON}`}>
          step {idx} missed
        </button>
      </div>
    );
  }
  return misses.includes(idx) && route.repairs ? <p className="text-center text-sm text-amber-300">You are here because step {idx} missed.</p> : null;
}

/** One big step at a time: what to slam, what to do, what to look for, what to check. */
interface StepScreenProps {
  step: GuideStep;
  idx: number;
  total: number;
  failed: boolean;
  misses: readonly number[];
  matInfo: MatInfoFn;
  go: (s: Screen) => void;
  /** Audit verdict for this step's materials; null for a step that spends none. */
  legality: StepLegality | null;
  /** Where done, back and "it missed" lead. */
  route: StepRoute;
  /** Where the failure panel's retry button jumps; null when the guide names no retry step. */
  retry: RetryTarget | null;
  /** The item before and after this step; null when there is nothing to draw. */
  items: StepItems | null;
  liveIcon: string | null;
}

export function StepScreen({ step, idx, total, failed, misses, matInfo, go, legality, route, retry, items, liveIcon }: StepScreenProps) {
  return (
    <div className="space-y-4 p-2 sm:p-4">
      <div className="flex items-center justify-center gap-2 text-xs text-neutral-400">
        <span className="uppercase tracking-wide">
          step {idx + 1} / {total}
        </span>
        {legality && <LegalityChip step={legality} />}
      </div>
      <RemedyNote idx={idx} misses={misses} route={route} go={go} />
      {/* instruction beside the item on a wide card, stacked above it in a drawer or on a phone */}
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 grow basis-[18rem] space-y-4">
          <StepMats step={step} matInfo={matInfo} />
          <p className="text-center text-lg font-medium text-neutral-100">{step.do}</p>
          {step.why && <p className="text-center text-sm text-neutral-400">{step.why}</p>}
          <StepNotes step={step} />
        </div>
        {items && (
          <div className="min-w-0 grow-[2] basis-[32rem]">
            <StepItemsPanel items={items} liveIcon={liveIcon} />
          </div>
        )}
      </div>
      <StepNav step={step} idx={idx} route={route} failed={failed} retry={retry} go={go} misses={misses} hasMiss={items?.hasMiss ?? false} />
    </div>
  );
}
