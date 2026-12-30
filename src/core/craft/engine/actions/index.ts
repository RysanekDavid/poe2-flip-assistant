import { isWanted, type CompiledTarget } from "../compile";
import { createPool } from "../pool";
import type { RuleOptions } from "../ruleOptions";
import type { EngineAction, EngineState } from "../types";
import { ABYSS_ACTIONS } from "./abyss";
import type { ActionCtx, Generator } from "./kit";
import { MARK_ACTIONS } from "./marks";
import { ORB_ACTIONS } from "./orbs";
import { WRITE_ACTIONS } from "./writes";

const GENERATORS: readonly Generator[] = [ORB_ACTIONS, WRITE_ACTIONS, ABYSS_ACTIONS, MARK_ACTIONS];

/**
 * What the plan's search leaves out of the game's rules. There is no limit on the ORDER of steps: a rule
 * that an unrevealed mod, a mark or Astrid's extra slot comes first looks harmless and is not. An essence
 * or an orb used before the reveal may take the hidden mod instead of a wanted one, the reroll omen is
 * only worth its price once the rest has landed, and a write needs its slot when it is cheap, not when
 * the other side is done. Such rules cost up to 18% on the goals tried and saved few items.
 */
export interface SearchScope {
  /** Most marks an item may carry at once. Two are worth under 1% and take half as many items again. */
  maxMarks: number;
  /** Also try essences and alloys whose guaranteed mod nobody asked for: under 1%, for twice the items. */
  unwantedWrites: boolean;
  fracture: boolean;
  /** Not to save work: with unwanted mods on both sides the plan would count on what the game won't do (orbs.ts). */
  carefulWhittling: boolean;
}

export const DEFAULT_SCOPE: SearchScope = { maxMarks: 1, unwantedWrites: false, fracture: true, carefulWhittling: true };
/** Everything the rules allow with that many marks: for tests and for judging someone else's order of work. */
export const WIDE_SCOPE: SearchScope = { maxMarks: 2, unwantedWrites: true, fracture: true, carefulWhittling: false };

export function createActionCtx(target: CompiledTarget, rules: RuleOptions, scope: SearchScope = DEFAULT_SCOPE): ActionCtx {
  const wanted = (classId: string): boolean => isWanted(target.classes.get(classId)!);
  return { target, rules, scope, writes: target.writes.filter((w) => scope.unwantedWrites || (wanted(w.classId) && !target.spec.leftOut.some((x) => x.itemId === w.itemId))), pool: createPool(target, rules), adds: new Map() };
}

/** Every legal currency use on this item, within the search scope, with its complete outcome distribution. */
export const legalActions = (ctx: ActionCtx, s: EngineState): EngineAction[] => GENERATORS.flatMap((g) => g(ctx, s));

export type { ActionCtx } from "./kit";
