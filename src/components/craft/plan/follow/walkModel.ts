import { z } from "zod/v3";
import type { DocItem, DocStep, PlanDocument } from "../../../../core/craft/engine/planDocument";
import type { ItemContext } from "../docItemView";
import { resultRows, type ResultRow } from "../resultModel";
import { isCut } from "./walkText";

/**
 * Following a plan one move at a time. All that is remembered is what the player pressed; where he
 * is, what he holds and what it cost are read back from the document, so "back" undoes all three.
 */

export const walkSchema = z.array(
  z.discriminatedUnion("kind", [
    /** The step was done and this line of its results was what came out. */
    z.object({ kind: z.literal("result"), step: z.string(), row: z.number().int().nonnegative() }),
    /** The step was done and the item was found under another step. */
    z.object({ kind: z.literal("found"), step: z.string(), to: z.string() }),
    /** The step was done and nothing fits what came out. */
    z.object({ kind: z.literal("unlisted"), step: z.string() }),
    /** One Divine Orb used on the finished item before listing it. */
    z.object({ kind: z.literal("orb"), step: z.string() }),
    /** A fresh base in hand. */
    z.object({ kind: z.literal("base") }),
  ]),
);
export type WalkEvent = z.infer<typeof walkSchema>[number];

export type Destination =
  | { kind: "step"; stepId: string }
  | { kind: "stop"; stop: "sell" | "use" | "buy-finished"; stepId: string | null }
  | { kind: "new-base"; stop: "new-base" | "drop"; stepId: string | null }
  | { kind: "no-step"; move: string | null };

type Next = DocStep["outcomes"][number]["next"];
type Solved = NonNullable<PlanDocument["plan"]>;

/** Where a result leads. Every lead of a document is one of these four. */
export function destinationOf(next: Next, byId: ReadonlyMap<string, DocStep>): Destination {
  const target = next.stepId === null ? undefined : byId.get(next.stepId);
  const stop = next.stop ?? target?.stop ?? null;
  const stepId = target?.id ?? null;
  if (stop === "new-base" || stop === "drop") return { kind: "new-base", stop, stepId };
  if (stop) return { kind: "stop", stop, stepId };
  return target ? { kind: "step", stepId: target.id } : { kind: "no-step", move: next.label };
}

export interface Done {
  stepId: string;
  /** The line picked; null where the item was looked up or not found. */
  row: ResultRow | null;
}

export interface Walked {
  at: Destination;
  /** The item in hand as far as the plan can show it. */
  item: DocItem | null;
  /** What was done to the base in hand, oldest first. */
  trail: Done[];
  /** The events that still fit this document. */
  events: WalkEvent[];
  /** Bases anything was used on. */
  bases: number;
  uses: number;
  /** Divine Orbs used on the base in hand after its last step. */
  orbs: number;
  /** Materials of those uses at the plan's average cost of each. */
  materials: number;
  /** Uses whose materials the plan could not price in full. */
  unpriced: number;
}

interface Road {
  byId: ReadonlyMap<string, DocStep>;
  first: DocStep;
  context: ItemContext;
}

const startOf = ({ first }: Road): Pick<Walked, "at" | "item" | "trail" | "orbs"> => ({ at: { kind: "step", stepId: first.id }, item: first.item, trail: [], orbs: 0 });

/** An item written without some of its mods is not shown as the one in hand. */
const whole = (step: DocStep, item: DocItem | null): DocItem | null => (item && isCut(step, item) ? null : item);

/** The next card is about the items its step is for; any other card is about what came out. */
function itemAt(road: Road, to: Destination, row: ResultRow): DocItem | null {
  if (to.kind === "no-step") return row.item;
  const there = to.stepId === null ? null : road.byId.get(to.stepId)!.item;
  return to.kind === "step" ? there : (row.item ?? there);
}

/** The move an event stands for, or null when it does not fit where the player is. */
function moveOf(road: Road, at: Destination, event: Exclude<WalkEvent, { kind: "base" | "orb" }>): { step: DocStep; to: Destination; item: DocItem | null; row: ResultRow | null } | null {
  const step = at.kind === "step" && at.stepId === event.step ? road.byId.get(event.step) : undefined;
  if (!step?.action) return null;
  if (event.kind === "unlisted") return { step, to: { kind: "no-step", move: null }, item: null, row: null };
  if (event.kind === "found") {
    const found = road.byId.get(event.to);
    return found ? { step, to: destinationOf({ stepId: found.id, label: found.action?.label ?? "", stop: found.stop }, road.byId), item: whole(step, found.item), row: null } : null;
  }
  const row = resultRows(step, road.byId, road.context)[event.row];
  if (!row) return null;
  const to = destinationOf(row.next, road.byId);
  return { step, to, item: whole(step, itemAt(road, to, row)), row };
}

function used(walked: Walked, step: DocStep): Pick<Walked, "uses" | "materials" | "unpriced" | "bases"> {
  const partly = step.action!.materials.some((m) => m.price === null);
  return {
    uses: walked.uses + 1,
    materials: walked.materials + step.action!.cost,
    unpriced: walked.unpriced + (partly ? 1 : 0),
    bases: walked.bases + (walked.trail.length === 0 ? 1 : 0),
  };
}

/** The Divine Orb a stop asks for: not a step, so it moves nothing and only costs. Null where no orb is asked for. */
function orbOn(road: Road, walked: Walked, stepId: string): Walked | null {
  const { at } = walked;
  const roll = at.kind === "stop" && at.stepId === stepId ? road.byId.get(stepId)?.rollAgain : undefined;
  if (!roll) return null;
  const { price } = roll.material;
  return { ...walked, orbs: walked.orbs + 1, uses: walked.uses + 1, materials: walked.materials + (price ?? 0), unpriced: walked.unpriced + (price === null ? 1 : 0) };
}

/** Plays the events over the plan; anything after the first one that does not fit is dropped. */
export function replay(plan: Solved, context: ItemContext, events: readonly WalkEvent[]): Walked {
  const road: Road = { byId: new Map(plan.steps.map((s) => [s.id, s])), first: plan.steps[0]!, context };
  let walked: Walked = { ...startOf(road), events: [], bases: 0, uses: 0, materials: 0, unpriced: 0 };
  for (const event of events) {
    if (event.kind === "base") {
      walked = { ...walked, ...startOf(road), events: [...walked.events, event] };
      continue;
    }
    if (event.kind === "orb") {
      const next = orbOn(road, walked, event.step);
      if (!next) break;
      walked = { ...next, events: [...walked.events, event] };
      continue;
    }
    const move = moveOf(road, walked.at, event);
    if (!move) break;
    walked = {
      ...walked,
      ...used(walked, move.step),
      at: move.to,
      item: move.item,
      trail: [...walked.trail, { stepId: move.step.id, row: move.row }],
      events: [...walked.events, event],
    };
  }
  return walked;
}

/** What has gone out so far, bases included; null when a base has no price. */
export function spent(walked: Walked, basePrice: number | null): number | null {
  if (walked.bases === 0) return 0;
  return basePrice === null ? null : walked.materials + walked.bases * basePrice;
}
