import { expectedTotal, planChain } from "./chain";
import { buildWorlds, solveRoutes, type PlanInput, type StartOption } from "./plan";
import { amountOf } from "./prices";
import { allSlots, slotInfo } from "./state";
import type { EngineState } from "./types";

/**
 * Rolling a magic base yourself against buying it: the full cost of getting one from white bases,
 * failed bases included. What the misses sell for is left out: it can exceed the cost, and then the
 * question has no answer in money.
 */

export interface MakeOrBuy {
  start: StartOption;
  /** What the market asks; null when unknown. */
  buy: number | null;
  /** Expected cost of rolling one; null when the white base has no price or it can't be rolled. */
  make: number | null;
  /** White bases used up on average; null with `make`. */
  bases: number | null;
}

const classesOf = (s: EngineState): string[] => allSlots(s).flatMap((t) => {
  const i = slotInfo(t);
  return i.kind === "mod" ? [i.classId] : [];
});

export function makeOrBuy(input: PlanInput, white: StartOption, wanted: (classId: string) => boolean): MakeOrBuy[] {
  const base = { ...input, goal: "own-use" as const, valuer: () => () => ({ value: 0, unknown: [] }), starts: [white], buyFinished: null };
  // only the bench work before the item is rare matters here
  const worlds = buildWorlds(base, { expand: (s) => s.rarity !== "R" });
  return input.starts.filter((s) => s.state.rarity === "M" && !s.owned).map((start) => {
    const none = { start, buy: amountOf(start.price), make: null, bases: null };
    if (start.ilvl > white.ilvl) return none;
    const needs = classesOf(start.state).filter(wanted);
    const acceptable = (s: EngineState): boolean => s.rarity === "M" && needs.every((c) => classesOf(s).includes(c));
    const [route] = solveRoutes({ ...base, acceptable }, worlds);
    if (route?.net == null || !route.solution.feasible) return none;
    const { solution, state, world: { graph } } = route;
    const again = expectedTotal(planChain(graph, solution, [state]), (s) => (solution.exits[s]!.kind === "new-base" ? 1 : 0), "none")[state]!;
    return { ...none, make: -route.net, bases: 1 / (1 - again) };
  });
}
