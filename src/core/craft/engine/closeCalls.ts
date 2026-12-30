import { outlooksOf } from "./effort";
import type { Edge } from "./graph";
import { HANDLING, scaleTrading, TIME_READINGS } from "./handling";
import { bestRoute, buildWorlds, buyingCost, goalOf, scoreOf, solveBest, type KnownPlans, type PlanInput, type Route, type World, type WorldOptions, type Worlds } from "./plan";
import { amountOf } from "./prices";
import { exitFacts, type Outlook } from "./restart";
import { RULE_VARIANTS } from "./ruleOptions";
import { actionValue } from "./solve";
import { stateId } from "./state";
import type { AnswerPart, EngineState, ReadingCause } from "./types";

/** Which other readings of the odds, the open rules and the trading times would change the answer. */

export interface CloseCall {
  id: string;
  label: string;
  /** The reading in a player's words. */
  plain: string;
  /** What kind of thing would have to be different. */
  cause: ReadingCause;
  /** Which parts of the answer change. */
  changes: readonly AnswerPart[];
  /** What the best start and its first action become under this reading. */
  start: string;
  first: string;
  /** Whether that is worth doing, when the reading turns a gain into a loss or back; null when it does not. */
  turns: "worth crafting" | "not worth crafting" | "worth selling as it is" | null;
}

/** Choices this much worse than the best (share of the start's value) still count as contenders. */
const CONTENDER = 0.15;
const SOME = 1e-3;

/** What is compared about a best route. Without its world, which can take a gigabyte. */
export type Answer = Pick<Route, "start" | "first" | "net"> & { solution: Pick<Route["solution"], "feasible"> };

const answerOf = ({ start, first, net, solution: { feasible } }: Route): Answer => ({ start, first, net, solution: { feasible } });

/** The answer in one word, so that two readings can be compared. */
export function standOf(input: PlanInput, r: Answer): NonNullable<CloseCall["turns"]> {
  if (input.goal === "sell") return r.start.owned && r.first.id === "sell" ? "worth selling as it is" : r.net! > SOME ? "worth crafting" : "not worth crafting";
  const buy = buyingCost(input);
  return r.solution.feasible && (buy == null || -r.net! < buy - SOME) ? "worth crafting" : "not worth crafting";
}

/** Items that fewer bases than this reach, whichever contending choices are made, keep their plan. */
const SELDOM = 1 / 200;

/** Chance of each result of an action; for a reveal, of the option being on offer. */
const chances = (e: Edge): number[] => (e.masks ? e.next.map((_, i) => e.p.reduce((n, p, k) => (e.masks![k]! & (1 << i) ? n + p : n), 0)) : [...e.p]);

/**
 * Items a contending plan can pass through: every base, and every rare reached often enough by
 * choices that are not clearly worse. Under another reading only these are worked out again; the
 * rest keep their plan. That makes a reading cost a fraction of a full solve and errs only on routes
 * that would first have to overtake a clearly better one, or that few bases ever take.
 */
function contenders({ graph }: World, best: Route): Set<number> {
  const slack = CONTENDER * Math.abs(best.value);
  const { value, rate } = best.solution;
  const reach = new Map<number, number>(graph.states.flatMap((s, i) => (s.rarity === "R" ? [] : [[i, 1] as const])));
  const queue = [...reach.keys()];
  for (const i of queue) {
    for (const e of graph.edges[i]!) {
      if (actionValue(e, value, i, rate) < value[i]! - slack) continue;
      const p = chances(e);
      e.next.forEach((to, k) => {
        const often = reach.get(i)! * p[k]!;
        // worth another look only when it is reached clearly more often than known so far
        if (often < SELDOM || often <= 1.5 * (reach.get(to) ?? 0)) return;
        reach.set(to, often);
        queue.push(to);
      });
    }
  }
  return new Set(reach.keys());
}

interface Settled {
  /** Null for an item to work out again, or one the plan never met (a reading can create some). */
  outlook: (s: EngineState) => Outlook | null;
}

/** Per world: what is taken over from its own best route. */
function settledIn(input: PlanInput, world: World, routes: readonly Route[]): Settled {
  const best = bestRoute(routes.filter((r) => r.world === world));
  if (!best) return { outlook: () => null };
  const open = contenders(world, best);
  const outlooks = outlooksOf(world.graph, best.solution, exitFacts(world.graph, goalOf(input, world, best.start)));
  return {
    outlook: (s) => {
      const i = world.graph.index.get(stateId(s));
      return i === undefined || open.has(i) ? null : outlooks[i]!;
    },
  };
}

/** Plans made with other trading times are only good for the price of time they were made at: 0. */
const freeOnly = (plans: KnownPlans): KnownPlans => new Map([...plans].map(([w, list]) => [w, list.filter((x) => x.rate === 0)]));

type Reading = Pick<CloseCall, "id" | "label" | "plain" | "cause">;

/** What another best route changes about the answer; null when it is the same one. */
export function changeOf(reading: Reading, input: PlanInput, best: Answer, other: Answer, otherInput = input): CloseCall | null {
  const [stand, now] = [standOf(input, best), standOf(otherInput, other)];
  const changes = [...(other.start.id === best.start.id ? [] : ["start" as const]), ...(other.first.id === best.first.id ? [] : ["first-action" as const]), ...(now === stand ? [] : ["verdict" as const])];
  return changes.length === 0 ? null : { ...reading, changes, start: other.start.label, first: other.first.label, turns: now === stand ? null : now };
}

/**
 * The best answer under each reading. One item level at a time, so that only one more world is held at once:
 * the best start is the best of each level's best. Only an item in hand is weighed against all others.
 */
function answersTo(input: PlanInput, worlds: Worlds, routes: readonly Route[], readings: readonly WorldOptions[]): Array<Answer | null> {
  const levels = input.starts.some((s) => s.owned) ? [[...worlds.keys()]] : [...worlds.keys()].map((ilvl) => [ilvl]);
  const best: Array<{ answer: Answer; score: number } | null> = readings.map(() => null);
  for (const level of levels) {
    const settled = new Map(level.map((ilvl) => [ilvl, settledIn(input, worlds.get(ilvl)!, routes)]));
    const known: NonNullable<PlanInput["known"]> = (s, ilvl) => settled.get(ilvl)!.outlook(s);
    const part = { ...input, starts: input.starts.filter((s) => level.includes(s.ilvl)), known };
    readings.forEach((options, i) => {
      const route = solveBest(part, buildWorlds(part, { ...options, expand: (s, ilvl) => known(s, ilvl) == null }));
      if (route && (!best[i] || scoreOf(route) > best[i].score)) best[i] = { answer: answerOf(route), score: scoreOf(route) };
    });
  }
  return best.map((b) => b?.answer ?? null);
}

/** `plans`: solved plans of the same worlds, to begin the searches with other trading times from. */
export function closeCallsOf(input: PlanInput, worlds: Worlds, routes: readonly Route[], plans: KnownPlans): CloseCall[] {
  const best = bestRoute(routes);
  if (!best) return [];
  const compare = (reading: Reading, other: Answer | null): CloseCall[] => {
    const made = other && changeOf(reading, input, best, other);
    return made ? [made] : [];
  };
  const readings: ReadonlyArray<Reading & { options: WorldOptions }> = [
    { id: "weights-half", label: "wanted mods half as common", plain: "the mods you want are only half as common as assumed", cause: "odds", options: { wantedScale: 0.5 } },
    { id: "weights-double", label: "wanted mods twice as common", plain: "the mods you want are twice as common as assumed", cause: "odds", options: { wantedScale: 2 } },
    ...RULE_VARIANTS.map((v) => ({ id: v.id, label: v.label, plain: v.plain, cause: "rule" as const, options: { rules: v.rules } })),
  ];
  const others = answersTo(input, worlds, routes, readings.map((r) => r.options));
  const changed = readings.flatMap(({ options: _, ...reading }, i) => compare(reading, others[i]!));
  if (input.goal !== "sell" || best.start.owned) return changed;
  const times = input.times ?? HANDLING;
  return [...changed, ...TIME_READINGS.flatMap(({ scale, ...reading }) =>
    compare({ ...reading, cause: "trade-time" }, solveBest({ ...input, times: scaleTrading(times, scale) }, worlds, freeOnly(plans))))];
}
