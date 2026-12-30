import type { AffixSide } from "../../../tools/craftmoves/catalog";
import type { CompiledTarget, Write } from "../compile";
import type { SearchScope } from "./index";
import type { Pool } from "../pool";
import type { RuleOptions } from "../ruleOptions";
import { addSlot, modToken, openOn, openSides, removeSlot, stateId, type SlotRef } from "../state";
import type { ActionKind, EngineAction, EngineState, MaterialUse, RolledResult } from "../types";

/** Shared pieces of the action generators: distributions are built from these and nothing else. */

export interface ActionCtx {
  target: CompiledTarget;
  pool: Pool;
  rules: RuleOptions;
  scope: SearchScope;
  /** Essences and alloys tried. By default only those that write a wanted mod (also a search limit). */
  writes: readonly Write[];
  /** Results of one random add by item: many items become the same one after a removal. */
  adds: Map<number, Map<string, readonly Outcome[]>>;
}

export type Generator = (ctx: ActionCtx, s: EngineState) => EngineAction[];

export interface Outcome {
  p: number;
  state: EngineState;
}

/** Adds up equal states, so an outcome list is a function of the resulting items only. */
export function merge(outcomes: readonly Outcome[]): Outcome[] {
  if (outcomes.length < 2) return [...outcomes];
  const byKey = new Map<number, Outcome>();
  for (const o of outcomes) {
    const key = stateId(o.state);
    const seen = byKey.get(key);
    byKey.set(key, seen ? { ...seen, p: seen.p + o.p } : o);
  }
  return [...byKey.values()];
}

export const rolled = (outcomes: readonly Outcome[]): RolledResult => ({ kind: "rolled", outcomes: merge(outcomes) });

export const then = (outcomes: readonly Outcome[], next: (s: EngineState) => readonly Outcome[]): Outcome[] =>
  merge(outcomes.flatMap((o) => next(o.state).map((n) => ({ p: o.p * n.p, state: n.state }))));

/** One random mod on any of `sides` that still has room. Empty when nothing can land. */
export function addRandom(ctx: ActionCtx, s: EngineState, sides: readonly AffixSide[], floor: number, locked = false): readonly Outcome[] {
  const id = stateId(s);
  const known = ctx.adds.get(id) ?? new Map<string, readonly Outcome[]>();
  ctx.adds.set(id, known);
  const key = `${sides.join()}|${floor}|${locked}`;
  const hit = known.get(key);
  if (hit) return hit;
  const open = sides.filter((side) => openOn(s, side) > 0);
  const made = ctx.pool.draw(s, open, floor).map((d) => ({ p: d.p, state: addSlot(s, d.side, modToken(d.classId, { locked })) }));
  known.set(key, made);
  return made;
}

/** Even pick among the slots a removal may take (assumed: no counted sample says otherwise). */
export const removeEvenly = (s: EngineState, refs: readonly SlotRef[]): Outcome[] => refs.map((r) => ({ p: 1 / refs.length, state: removeSlot(s, r) }));

export const use = (id: string, label: string, qty = 1): MaterialUse => ({ id, label, qty });

export const action = (kind: ActionKind, id: string, label: string, materials: readonly MaterialUse[], result: EngineAction["result"]): EngineAction => ({ id, kind, label, materials, result });

/** Drops an action whose outcome list is empty: the game would refuse it. */
export const ifPossible = (kind: ActionKind, id: string, label: string, materials: readonly MaterialUse[], outcomes: readonly Outcome[]): EngineAction[] =>
  outcomes.length > 0 ? [action(kind, id, label, materials, rolled(outcomes))] : [];

export interface SideOmen {
  key: "sinistral" | "dextral";
  side: AffixSide;
}
export const SIDE_OMENS: readonly SideOmen[] = [
  { key: "sinistral", side: "prefix" },
  { key: "dextral", side: "suffix" },
];

export const bothSidesOpen = (s: EngineState): boolean => openSides(s).length === 2;
