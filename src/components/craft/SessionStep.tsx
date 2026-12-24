"use client";

import { Check, ChevronLeft, AlertTriangle, ClipboardCheck, FlaskConical } from "lucide-react";
import type { GuideStep } from "../../core/craftRecipes";
import type { RetryTarget } from "../../core/craftRetry";
import type { StepLegality } from "../../core/craftProvenance/schema";
import { LegalityChip } from "./ProvenanceChips";
import type { MatInfoFn } from "./craftView";
import type { StepItems } from "./recipeStates";
import { StepItemsPanel } from "./StepItemsPanel";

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
              {icon ? (
                // eslint-disable-next-line @next/next/no-img-element -- poecdn item art
                <img src={icon} alt="" className="max-h-14 max-w-14 object-contain" />
              ) : (
                <span className="text-2xl text-neutral-700">?</span>
              )}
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

interface FailPanelProps {
  onFail: string;
  idx: number;
  retry: RetryTarget | null;
  misses: readonly number[];
  next: Screen;
  prev: Screen;
  go: (s: Screen) => void;
}

/** The failure branch: what the guide says to do, plus a one-click jump to the step it names. */
function FailPanel({ onFail, idx, retry, misses, next, prev, go }: FailPanelProps) {
  return (
    <div className="rounded-md border border-amber-900/60 bg-amber-950/30 p-3 text-sm text-amber-300">
      <p className="mb-2 font-medium">it failed — now what:</p>
      <p>{onFail}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {retry && (
          <button
            onClick={() => go(stepScreen(retry.idx, misses))}
            className="rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-600"
          >
            <span aria-hidden="true">↺ </span>
            {retry.idx === idx ? `redo this step (${retry.label})` : `back to ${retry.label}`}
          </button>
        )}
        <button onClick={() => go(prev)} className="rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-800">
          <span aria-hidden="true">← </span>back
        </button>
        <button onClick={() => go(next)} className="rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-800">
          continue anyway<span aria-hidden="true"> →</span>
        </button>
        <button onClick={() => go({ kind: "outcome", brick: true })} className="rounded border border-red-900/60 px-2 py-1 text-xs text-red-300 hover:bg-red-950/40">
          abort attempt (brick)
        </button>
      </div>
    </div>
  );
}

interface StepNavProps {
  step: GuideStep;
  idx: number;
  last: boolean;
  failed: boolean;
  retry: RetryTarget | null;
  go: (s: Screen) => void;
  misses: readonly number[];
  /** The preview draws a miss for this step, even where the guide has no failure note on it. */
  hasMiss: boolean;
}

/** A reveal step's miss is often handled by the step after it. */
const MISS_WITHOUT_NOTE = "Not the roll you wanted? This step's text and the next one say what to do.";

/** Done / back / failed controls, or the failure branch once "it failed" was pressed. */
function StepNav({ step, idx, last, failed, retry, go, misses, hasMiss }: StepNavProps) {
  const onFail = step.onFail ?? (hasMiss ? MISS_WITHOUT_NOTE : null);
  const finish: Screen = { kind: "outcome", brick: false };
  const next: Screen = last ? finish : stepScreen(idx + 1, misses);
  const prev: Screen = idx === 0 ? { kind: "shop" } : stepScreen(idx - 1, misses);
  if (failed && onFail) {
    const carried: Screen = last ? finish : stepScreen(idx + 1, [...misses, idx + 1]);
    return <FailPanel onFail={onFail} idx={idx} retry={retry} misses={misses} next={carried} prev={prev} go={go} />;
  }
  return (
    <div className="flex items-center gap-2 pt-1">
      <button
        onClick={() => go(prev)}
        className="inline-flex items-center gap-1 rounded border border-neutral-700 px-2.5 py-1.5 text-sm text-neutral-400 hover:bg-neutral-800"
      >
        <ChevronLeft className="h-4 w-4" /> back
      </button>
      <button
        onClick={() => go(next)}
        className="ml-auto inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-600"
      >
        <Check className="h-4 w-4" /> {last ? "done — finish" : "done → next"}
      </button>
      {onFail && (
        <button onClick={() => go(stepScreen(idx, misses, true))} className="rounded-md border border-amber-800/60 px-3 py-1.5 text-sm text-amber-400 hover:bg-amber-950/30">
          ✗ it failed
        </button>
      )}
    </div>
  );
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
  /** Where the failure panel's retry button jumps; null when the guide names no retry step. */
  retry: RetryTarget | null;
  /** The item before and after this step; null when there is nothing to draw. */
  items: StepItems | null;
  liveIcon: string | null;
}

export function StepScreen({ step, idx, total, failed, misses, matInfo, go, legality, retry, items, liveIcon }: StepScreenProps) {
  return (
    <div className="space-y-4 p-2 sm:p-4">
      <div className="flex items-center justify-center gap-2 text-xs text-neutral-400">
        <span className="uppercase tracking-wide">
          step {idx + 1} / {total}
        </span>
        {legality && <LegalityChip step={legality} />}
      </div>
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
      <StepNav step={step} idx={idx} last={idx === total - 1} failed={failed} retry={retry} go={go} misses={misses} hasMiss={items?.hasMiss ?? false} />
    </div>
  );
}
