"use client";

import { useMemo, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import type { CraftGuide } from "../../core/craftRecipes";
import { flattenGuide, resolveRetry, type RetryTarget } from "../../core/craftRetry";
import type { StepLegality } from "../../core/craftProvenance/schema";
import type { MatInfoFn } from "./craftView";
import type { StepItemsFn, StepRoute } from "./recipeStates";
import { StepScreen, type Screen } from "./SessionStep";

/**
 * The guide runner of a recipe session: a phase stepper, one big step at a time with done /
 * failed / retry branching, and slots for the caller's shopping and result screens. The caller
 * owns the screen state (and where it is stored).
 */

const PILL = "rounded-full px-2 py-0.5 text-xs";

/** Phase stepper — shopping first, guide phases with ✓ once passed, result last. */
function SessionStepper({ guide, screen, curPhase, onReset }: { guide: Pick<CraftGuide, "phases">; screen: Screen; curPhase: string | null; onReset: (() => void) | null }) {
  const curIdx = screen.kind === "outcome" ? guide.phases.length : curPhase ? guide.phases.findIndex((p) => p.title === curPhase) : -1;
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-t-md border-b border-neutral-800/70 bg-neutral-950/40 px-3 py-2">
      <span className={`${PILL} ${screen.kind === "shop" ? "bg-sky-900/60 font-medium text-sky-200" : "bg-neutral-800/60 text-emerald-500"}`}>
        {screen.kind === "shop" ? "shopping" : "✓ shopping"}
      </span>
      {guide.phases.map((p, i) => (
        <span key={p.title} className="flex items-center gap-1">
          <span aria-hidden className="text-neutral-500">›</span>
          <span
            title={p.title}
            className={`${PILL} max-w-[14rem] truncate ${
              curPhase === p.title ? "bg-emerald-900/60 font-medium text-emerald-200" : i < curIdx ? "bg-neutral-800/60 text-emerald-500" : "bg-neutral-800/60 text-neutral-400"
            }`}
          >
            {i < curIdx ? `✓ ${p.title}` : p.title}
          </span>
        </span>
      ))}
      <span className="flex items-center gap-1">
        <span aria-hidden className="text-neutral-500">›</span>
        <span className={`${PILL} ${screen.kind === "outcome" ? "bg-fuchsia-900/60 font-medium text-fuchsia-200" : "bg-neutral-800/60 text-neutral-400"}`}>result</span>
      </span>
      {onReset && (
        <button type="button" onClick={onReset} title="reset the session (nothing is logged)" className="ml-auto inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-neutral-300">
          <RotateCcw aria-hidden className="h-3 w-3" /> reset
        </button>
      )}
    </div>
  );
}

/** Broken retryFrom refs already stop the server at RECIPES import and the planner at generation
 *  (testCraftRetry / assertGuideRetryRefs), so one can't reach a guide served here; if it somehow
 *  does, log it and keep the craft usable without the button rather than crash mid-craft. */
function retryTargetFor(guide: Pick<CraftGuide, "phases">, idx: number): RetryTarget | null {
  const resolved = resolveRetry(guide, idx);
  if (!resolved) return null;
  if (resolved.ok) return resolved.target;
  console.error(`[craft-session] ${resolved.reason}`);
  return null;
}

export interface GuideRunnerProps {
  guide: Pick<CraftGuide, "phases">;
  screen: Screen;
  go: (s: Screen) => void;
  matInfo: MatInfoFn;
  /** Audit verdict for a step's materials; null for none. */
  legality: (idx: number) => StepLegality | null;
  /** Shown while a session is in progress; null hides the reset control. */
  onReset: (() => void) | null;
  /** The shopping screen (it starts the session by moving to step 0). */
  shop: ReactNode;
  /** The result screen. */
  outcome: (brick: boolean) => ReactNode;
  /** The item before and after a step. */
  itemsAt: StepItemsFn;
  /** Where a step's buttons lead. */
  routeAt: (idx: number, total: number, misses: readonly number[]) => StepRoute;
  /** Live art for a base with no self-hosted icon. */
  liveIcon: string | null;
}

export function GuideRunner({ guide, screen, go, matInfo, legality, onReset, shop, outcome, itemsAt, routeAt, liveIcon }: GuideRunnerProps) {
  const steps = useMemo(() => flattenGuide(guide), [guide]);
  const cur = screen.kind === "step" ? steps[screen.idx] : undefined;
  return (
    <div className="rounded-md border border-neutral-800 bg-neutral-900">
      <SessionStepper guide={guide} screen={screen} curPhase={cur?.phase ?? null} onReset={onReset} />
      {screen.kind === "shop" && shop}
      {screen.kind === "step" && cur && (
        <StepScreen
          step={cur.step}
          idx={screen.idx}
          total={steps.length}
          failed={screen.failed}
          misses={screen.misses ?? []}
          matInfo={matInfo}
          go={go}
          legality={legality(screen.idx)}
          retry={retryTargetFor(guide, screen.idx)}
          route={routeAt(screen.idx, steps.length, screen.misses ?? [])}
          items={itemsAt({ idx: screen.idx, failed: screen.failed, misses: screen.misses ?? [] })}
          liveIcon={liveIcon}
        />
      )}
      {screen.kind === "outcome" && outcome(screen.brick)}
    </div>
  );
}
