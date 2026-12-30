import { HANDLING } from "../../core/craft/engine/handling";
import type { Play } from "../../core/craft/engine/corpus/scoreGoal";
import type { Route, World } from "../../core/craft/engine/plan";
import { amountOf, type MaterialPrices } from "../../core/craft/engine/prices";
import type { RestartSolution } from "../../core/craft/engine/restart";
import { isFullView, planView, realWorld } from "../../core/craft/engine/simulator/fromPlan";
import { NOT_SOLD } from "./simulateWeapon";
import { simulate, type ItemView, type SimulatorInput, type SimulatorResult } from "../../core/craft/engine/simulator/run";
import type { EngineState } from "../../core/craft/engine/types";
import { seededRandom } from "../../core/craft/engine/walks";
import type { CraftCatalog } from "../../core/tools/craftmoves/catalog";

const viewOf = (s: EngineState): ItemView => ({ ...s, prefix: s.prefix.tokens, suffix: s.suffix.tokens });

export interface Played {
  /** Mean cost to a finished item, the player's time included, and its standard error. */
  cost: number;
  error: number;
  runs: number;
}

/** Handling seconds one choice is played for at most: a craft of a hundred hours gets fewer runs, not a longer wait. */
const MOST_PLAYED = 1e7;
const PILOT = 50;

interface Table {
  cat: CraftCatalog;
  world: World;
  solution: RestartSolution;
  prices: MaterialPrices;
}

/** A pilot says how long one run takes, so the runs asked for fit into the handling time allowed. */
function sample(t: Table, from: Pick<SimulatorInput, "start" | "next" | "first">, asked: number, seed: number): { result: SimulatorResult; runs: number } {
  const { target, rules } = t.world.ctx;
  const play = (runs: number, at: number): SimulatorResult => simulate({
    world: realWorld(t.cat, target, rules),
    plan: planView(t.world, t.solution),
    classOf: target.classOf,
    ...from,
    times: HANDLING,
    priceOf: (id) => {
      const amount = amountOf(t.prices.quote(id));
      if (amount == null) throw new Error(`simulator: the plan uses ${id}, which has no price`);
      return amount;
    },
    sell: NOT_SOLD,
    isFull: isFullView(target),
    again: false,
    random: seededRandom(at),
  }, runs);
  const pilot = play(Math.min(PILOT, asked), seed);
  const runs = Math.min(asked, Math.max(PILOT, Math.floor(MOST_PLAYED / Math.max(1, pilot.seconds))));
  return { result: play(runs, seed + 1_000), runs };
}

/** Makes one choice on a real item and follows the engine's plan from there to a finished item. */
export function playChoice(cat: CraftCatalog, p: Play, first: string | null, timePrice: number, asked: number, seed: number): Played {
  const next = p.next && { item: viewOf(p.next.start.state), price: p.next.price! };
  const from = { start: { item: viewOf(p.state), price: 0 }, ...(next ? { next } : {}), ...(first ? { first } : {}) };
  const { result: r, runs } = sample({ cat, world: p.world, solution: p.solution, prices: p.prices }, from, asked, seed);
  // the item is already there: nobody spends time on finding it
  return { cost: r.meanSpend + timePrice * (r.seconds - HANDLING.buy), error: r.error, runs };
}

export interface PlayedPlan extends Played {
  /** Money alone, bases and materials, which is what a creator's bill counts. */
  money: number;
}

/** A whole craft from a bought base, started over as often as the plan says. */
export function playPlan(cat: CraftCatalog, route: Route, prices: MaterialPrices, timePrice: number, asked: number, seed: number): PlayedPlan {
  if (route.price == null) throw new Error(`simulator: ${route.start.id} has no price`);
  const start = { item: viewOf(route.start.state), price: route.price };
  const { result: r, runs } = sample({ cat, world: route.world, solution: route.solution, prices }, { start }, asked, seed);
  return { money: r.meanSpend, cost: r.meanSpend + timePrice * r.seconds, error: r.error, runs };
}
