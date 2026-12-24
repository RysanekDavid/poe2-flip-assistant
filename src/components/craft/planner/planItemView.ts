import type { ItemView, ItemViewLine } from "../../../core/itemView";
import type { ItemStateView, PlanResponse } from "../../../lib/tools/craftPlannerContract";
import type { StepItemsFn } from "../recipeStates";

/**
 * The planner's abstract item (wanted mods + junk of a side) as the shared item window reads it.
 * The plan has no rolls for junk, so such a line names its role.
 */

type Affix = ItemStateView["affixes"][number];
type Target = PlanResponse["targets"][number];
/** The parts of a plan the item windows read. */
export type PlanItemSource = Pick<PlanResponse, "base" | "targets" | "bill" | "guide"> & { steps: ReadonlyArray<Pick<PlanResponse["steps"][number], "after">> };

const sigOf = (a: Affix): string => `${a.side}|${a.kind}|${a.target ?? "-"}|${a.alt ?? "-"}|${a.unrevealed ? 1 : 0}`;

function line(a: Affix, targets: readonly Target[]): Pick<ItemViewLine, "text" | "origin"> {
  if (a.unrevealed) return { text: `unrevealed desecrated ${a.side === "any" ? "mod" : a.side} — reveal at the Well`, origin: "hidden" };
  const t = a.target != null ? targets[a.target] : undefined;
  // a pool slot shows the candidate the plan assumes landed (any other one of the pool is as good)
  const landed = t && a.alt != null ? t.candidates[a.alt] : undefined;
  if (landed) return { text: `${landed.text} (or another of the pool)`, origin: a.kind };
  if (t) return { text: t.text, origin: a.kind };
  const role = a.kind === "fractured" ? "fractured anchor" : a.kind === "crafted" ? "crafted mod" : "a mod you don't need";
  return { text: `${role}${a.side === "any" ? " (either side)" : ""}`, origin: a.kind === "explicit" ? "junk" : a.kind };
}

export function planItemView(state: ItemStateView, plan: PlanItemSource): ItemView {
  // keys count repeats, so two identical junk mods stay two lines and the step diff sees one leave
  const seen = new Map<string, number>();
  const lines = state.affixes.map((a): ItemViewLine => {
    const n = (seen.get(sigOf(a)) ?? 0) + 1;
    seen.set(sigOf(a), n);
    return { key: `${sigOf(a)}#${n}`, side: a.side, tier: null, target: false, ...line(a, plan.targets) };
  });
  return {
    name: null,
    baseName: plan.base.name,
    itemClass: plan.base.itemClass,
    rarity: state.rarity,
    ilvl: plan.base.ilvl,
    properties: [],
    quality: state.quality,
    qualityNote: state.catalyst ? (plan.bill.find((m) => m.id === state.catalyst)?.label ?? state.catalyst) : null,
    sockets: 0,
    augments: [],
    implicits: [],
    lines,
    open: null,
    corrupted: false,
    sanctified: false,
  };
}

/** Guide step → the item around it. A plan knows the item per part (phase), not per click. */
export function planStepItems(plan: PlanItemSource): StepItemsFn {
  // guide phase i is the unrolled plan step i
  const partOf = plan.guide.phases.flatMap((phase, i) => phase.steps.map(() => ({ i, clicks: phase.steps.length })));
  const partAt = (idx: number): { i: number; clicks: number } => {
    const part = partOf[idx];
    if (!part || !plan.steps[part.i]) throw new Error(`planner: guide step ${idx + 1} has no plan step`);
    return part;
  };
  const before = (i: number): ItemView | null => {
    const step = plan.steps[i - 1];
    return step ? planItemView(step.after, plan) : null;
  };
  const unknown = { next: null, missed: false, hasMiss: false } as const;
  return ({ idx, failed, misses }) => {
    const part = partAt(idx);
    const unit = part.clicks > 1 ? "part" : "step";
    const nextLabel = `after this ${unit}`;
    const lost = misses.find((m) => m <= idx);
    if (lost !== undefined) {
      const note = "You carried on after a miss — the plan does not know what you rolled.";
      return { ...unknown, now: before(partAt(lost - 1).i), nowLabel: `before the miss at step ${lost}`, nextLabel, note };
    }
    const now = before(part.i);
    // mid-part the item has already moved on from the part's start state, so say which one this is
    const nowLabel = part.clicks > 1 || failed ? `before this ${unit}` : "your item now";
    const note = now ? null : "The plan draws nothing before its first step — you start from the bought base.";
    if (failed) return { ...unknown, now, nowLabel, nextLabel, note };
    return { ...unknown, now, nowLabel, next: planItemView(plan.steps[part.i]!.after, plan), nextLabel, note: null };
  };
}
