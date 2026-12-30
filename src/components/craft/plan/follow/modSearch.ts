import type { DocStep, PlanDocument } from "../../../../core/craft/engine/planDocument";
import { boughtFloor, type BoughtFloor } from "../boughtFloor";
import { nameOf } from "./walkText";

/** Finding a situation by the wanted mods on the item, for a result no line lists. */

export interface Wanted {
  /** The short name the player ticks. */
  name: string;
  /** Mods the goal treats alike share a kind: any two of the elements are one situation. */
  kind: string;
}

type Solved = NonNullable<PlanDocument["plan"]>;

function kindOf(doc: PlanDocument, label: string): string {
  const need = doc.goal.results.flatMap((r) => r.needs).find((n) => n.anyOf.includes(label));
  return need ? [...need.anyOf].sort().join("|") : label;
}

/** The wanted mods on the step's item by the short name the player ticks, each name once. */
const namesOn = (step: DocStep, floor: BoughtFloor | null): string[] => [...new Set(step.item.mods.flatMap((m) => (m.kind === "mod" && m.wanted ? [nameOf(m, floor)] : [])))];

export function wantedOf(doc: PlanDocument, plan: Solved): Wanted[] {
  const kinds = new Map<string, Set<string>>();
  const floor = boughtFloor(doc);
  for (const mod of plan.steps.flatMap((s) => s.item.mods)) {
    if (mod.kind !== "mod" || !mod.wanted) continue;
    const name = nameOf(mod, floor);
    // a short name drops the tier, so one name can stand for several mods and has to match all of them
    kinds.set(name, (kinds.get(name) ?? new Set<string>()).add(kindOf(doc, mod.label)));
  }
  return [...kinds].map(([name, set]) => ({ name, kind: [...set].sort().join("|") })).sort((a, b) => a.name.localeCompare(b.name));
}

export const SIDES = ["prefix", "suffix"] as const;
export type Unwanted = Record<(typeof SIDES)[number], number>;

/** How many mods on each side of the step's item are unwanted; null where the step is written without them. */
export function unwantedOn(step: DocStep): Unwanted | null {
  if (step.stop === "drop" || step.stop === "new-base") return null;
  const on = (side: keyof Unwanted): number => step.item.mods.filter((m) => m.kind === "mod" && !m.wanted && m.side === side).length;
  return { prefix: on("prefix"), suffix: on("suffix") };
}

/** Steps for an item holding exactly these wanted mods, the ones most bases come past first. */
export function stepsHolding(doc: PlanDocument, plan: Solved, picked: readonly Wanted[], rarities: ReadonlySet<string>): DocStep[] {
  const key = (kinds: string[]): string => kinds.sort().join("+");
  const want = key(picked.map((p) => p.kind));
  const floor = boughtFloor(doc);
  const kindByName = new Map(wantedOf(doc, plan).map((w) => [w.name, w.kind]));
  return plan.steps
    .filter((s) => (rarities.size === 0 || rarities.has(s.item.rarity)) && key(namesOn(s, floor).map((n) => kindByName.get(n)!)) === want)
    .sort((a, b) => (b.reachedPerBase ?? b.reached) - (a.reachedPerBase ?? a.reached));
}
