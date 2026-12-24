import type { ItemView, ResolvedPreview } from "../../core/itemView";

/** The item through a recipe, read by guide step (1-based; 0 is the base you buy). */

export interface StepItems {
  /** null when the plan has no state before the step (its first one). */
  now: ItemView | null;
  after: ItemView;
  /** The item after a miss, when the guide says what that looks like. */
  miss: ItemView | null;
  /** Heading of the `after` window. */
  afterLabel: string;
}

export type StepItemsFn = (idx: number) => StepItems | null;

export function itemAfter(preview: ResolvedPreview, step: number): ItemView {
  // a step that changes nothing has no entry: the item is still the last one that did
  return preview.steps.filter((s) => s.step <= step).at(-1)?.after ?? preview.base;
}

export function recipeStepItems(preview: ResolvedPreview): StepItemsFn {
  return (idx) => ({
    now: itemAfter(preview, idx),
    after: itemAfter(preview, idx + 1),
    miss: preview.steps.find((s) => s.step === idx + 1)?.miss ?? null,
    afterLabel: "after this step",
  });
}
