import type { ItemView, ResolvedPreview } from "../../core/itemView";

/**
 * What the two item windows of a guide step show, and under which heading. Pure, so the hit, failed
 * and continue-anyway paths are testable without the UI. Steps are numbered from 1; 0 is the base.
 */

export interface StepPosition {
  idx: number; // 0-based guide step
  failed: boolean; // "it failed" is pressed on it
  misses: readonly number[]; // step numbers the player carried on from with "continue anyway"
}

export interface StepItems {
  /** null when there is no state to show (a plan's very first step). */
  now: ItemView | null;
  nowLabel: string;
  /** null when the preview does not know what this step leaves behind. */
  next: ItemView | null;
  nextLabel: string;
  /** `next` is a missed item. */
  missed: boolean;
  /** Why a window is absent. */
  note: string | null;
  /** The preview draws a miss for this step, even where the guide has no failure note on it. */
  hasMiss: boolean;
}

export type StepItemsFn = (at: StepPosition) => StepItems | null;

type PreviewStepView = ResolvedPreview["steps"][number];

/** The hit path: remedy steps and optional gambles are not part of it. */
export function itemAfter(preview: ResolvedPreview, step: number): ItemView {
  // a step that changes nothing has no entry: the item is still the last one that did
  return preview.steps.filter((s) => s.step <= step && s.kind === "main").at(-1)?.after ?? preview.base;
}

const entryOf = (preview: ResolvedPreview, step: number): PreviewStepView | undefined => preview.steps.find((s) => s.step === step);

const view = (parts: Pick<StepItems, "now" | "nowLabel"> & Partial<StepItems>): StepItems => ({
  next: null,
  nextLabel: "after this step",
  missed: false,
  note: null,
  hasMiss: false,
  ...parts,
});

/** After a hit on every step so far. */
function hitPath(preview: ResolvedPreview, step: number, failed: boolean): StepItems {
  const entry = entryOf(preview, step);
  const now = itemAfter(preview, step - 1);
  const hasMiss = entry?.kind !== "afterMiss" && entry?.miss != null;
  if (failed) {
    if (!hasMiss) return view({ now, nowLabel: "your item before this step" });
    return view({ now, nowLabel: "your item now", next: entry!.miss, nextLabel: "if it missed", missed: true, hasMiss });
  }
  if (entry?.kind === "afterMiss") {
    return view({ now, nowLabel: "your item now", note: "This step is only for a miss on the step before." });
  }
  const nextLabel = entry?.kind === "optional" ? "if you take the optional step" : "after this step";
  return view({ now, nowLabel: "your item now", next: entry?.after ?? now, nextLabel, hasMiss });
}

/** The miss whose carried path still describes the item, or the step where that knowledge ends. */
function trailOf(preview: ResolvedPreview, misses: readonly number[]): { origin: PreviewStepView } | { lostAt: number } {
  let origin: PreviewStepView | null = null;
  for (const step of misses) {
    const entry = entryOf(preview, step);
    // a second miss is only drawn when it is the remedy for the one before
    const follows = origin === null || (entry?.kind === "afterMiss" && step === origin.step + 1);
    if (!entry?.miss || !follows) return { lostAt: step };
    origin = entry;
  }
  return { origin: origin! };
}

/** The item on a missed path just before `step`. */
const onTrail = (origin: PreviewStepView, step: number): ItemView => origin.missPath.filter((m) => m.step < step).at(-1)?.item ?? origin.miss!;

function lastKnown(preview: ResolvedPreview, misses: readonly number[], lostAt: number): StepItems {
  const earlier = misses.filter((m) => m < lostAt);
  const trail = earlier.length > 0 ? trailOf(preview, earlier) : null;
  const item = trail && "origin" in trail ? onTrail(trail.origin, lostAt) : itemAfter(preview, lostAt - 1);
  return view({ now: item, nowLabel: `before the miss at step ${lostAt}`, note: "You carried on after a miss this preview does not draw." });
}

function missedPath(preview: ResolvedPreview, step: number, failed: boolean, misses: readonly number[]): StepItems {
  const trail = trailOf(preview, misses);
  if ("lostAt" in trail) return lastKnown(preview, misses, trail.lostAt);
  const { origin } = trail;
  const entry = entryOf(preview, step);
  const now = onTrail(origin, step);
  // only the remedy right after the miss has a miss of its own on this path
  const ownMiss = entry?.kind === "afterMiss" && step === origin.step + 1 ? entry.miss : null;
  if (failed) {
    if (!ownMiss) return view({ now, nowLabel: "your item before this step" });
    return view({ now, nowLabel: "your item now", next: ownMiss, nextLabel: "if it missed", missed: true, hasMiss: true });
  }
  const after = origin.missPath.find((m) => m.step === step)?.item ?? (entry ? null : now);
  const note = after ? null : "This step is not drawn after a miss.";
  return view({ now, nowLabel: "your item now", next: after, note, hasMiss: ownMiss !== null });
}

export function recipeStepItems(preview: ResolvedPreview): StepItemsFn {
  return ({ idx, failed, misses }) => {
    const step = idx + 1;
    const before = misses.filter((m) => m < step);
    return before.length === 0 ? hitPath(preview, step, failed) : missedPath(preview, step, failed, before);
  };
}

/** Where the buttons of a step lead; indexes are 0-based, null = the result screen or the shopping list. */
export interface StepRoute {
  next: number | null;
  prev: number | null;
  /** The step that repairs a miss on this one. */
  fix: number | null;
  /** This step repairs the one before, which did not miss: nothing to do here. */
  notNeeded: boolean;
  /** This step repairs a miss on the one before. */
  repairs: boolean;
}

/** A remedy step is walked only after its miss, so a hit goes past it and "back" skips it too. */
export function stepRoute(preview: ResolvedPreview | null, total: number, idx: number, misses: readonly number[]): StepRoute {
  const isRemedy = (i: number): boolean => preview !== null && entryOf(preview, i + 1)?.kind === "afterMiss";
  // step numbers count from 1, so the step before index i is number i
  const needed = (i: number): boolean => !isRemedy(i) || misses.includes(i);
  let next = idx + 1;
  while (next < total && isRemedy(next)) next++;
  let prev = idx - 1;
  while (prev >= 0 && !needed(prev)) prev--;
  return {
    next: next < total ? next : null,
    prev: prev >= 0 ? prev : null,
    fix: !isRemedy(idx) && idx + 1 < total && isRemedy(idx + 1) ? idx + 1 : null,
    notNeeded: !needed(idx),
    repairs: isRemedy(idx),
  };
}

/** 0 = the base, 1..n = after that step. */
export type Stage = number | "finished";

export interface ShowcaseStage {
  shown: ItemView;
  previous: ItemView | null;
  label: string;
}

/** The showcase stepper's window: a remedy or gamble step shows its own outcome and says which it is. */
export function showcaseStage(preview: ResolvedPreview, stage: Stage): ShowcaseStage {
  if (stage === "finished") return { shown: preview.finished, previous: null, label: "finished item" };
  if (stage === 0) return { shown: preview.base, previous: null, label: "base you buy" };
  const entry = entryOf(preview, stage);
  if (entry?.kind === "afterMiss") {
    const previous = entryOf(preview, stage - 1)?.miss ?? null;
    return { shown: entry.after, previous, label: `after step ${stage} — only if step ${stage - 1} missed` };
  }
  const previous = itemAfter(preview, stage - 1);
  const shown = entry?.after ?? previous;
  if (entry?.kind === "optional") return { shown, previous, label: `after step ${stage} — optional, not in the finished item` };
  return { shown, previous, label: entry ? `after step ${stage}` : `after step ${stage} — item unchanged` };
}
