import type { CraftCatalog } from "../../tools/craftmoves/catalog";
import { GOAL_DETAIL, goalTarget, type CraftGoalInput, type GoalDetail } from "./goal";
import { StateCapError } from "./graph";
import { buildWorlds, type PlanInput, type StartOption, type Worlds } from "./plan";
import type { TargetSpec } from "./target";

/** A goal planned at the finest level of detail that fits the state cap. */

export interface GoalWorlds {
  /** The goal as it was planned: the asked one, or one that tells more apart. */
  goal: CraftGoalInput;
  detail: GoalDetail;
  spec: TargetSpec;
  starts: readonly StartOption[];
  worlds: Worlds;
  /** What the search leaves out because the goal was too large, in words. */
  leftOut: readonly string[];
}

export type GoalWorldInput = Omit<PlanInput, "spec" | "starts" | "goal" | "valuer" | "acceptable" | "buyFinished">;

/** `finer`: the same goal with more kept apart, tried first. `startsOf` is asked again for every level of detail: the words an item is described in change with it. */
export function buildGoalWorlds(cat: CraftCatalog, goal: CraftGoalInput, input: GoalWorldInput, startsOf: (spec: TargetSpec) => readonly StartOption[], finer: readonly CraftGoalInput[] = []): GoalWorlds {
  let [last, tried]: [StateCapError | null, string] = [null, ""];
  const attempts = [...finer.map((g) => ({ g, detail: GOAL_DETAIL[0] })), ...GOAL_DETAIL.map((detail) => ({ g: goal, detail }))];
  for (const { g, detail } of attempts) {
    const { spec, leftOut } = goalTarget(cat, g, detail);
    const search = JSON.stringify([spec.classes, spec.results]);
    if (search === tried) continue;
    tried = search;
    const starts = startsOf(spec);
    try {
      return { goal: g, detail, spec, starts, worlds: buildWorlds({ ...input, spec, starts }), leftOut };
    } catch (e) {
      if (!(e instanceof StateCapError)) throw e;
      last = e;
    }
  }
  throw new StateCapError(`the goal is too large even after merging: ${last!.message}`);
}
