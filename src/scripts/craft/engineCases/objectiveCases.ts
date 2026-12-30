import assert from "node:assert/strict";
import { earningsOf, rateOf, solveAtRate, solveForRate } from "../../../core/craft/engine/effort";
import type { Edge, Graph } from "../../../core/craft/engine/graph";
import { HANDLING, type HandlingTimes } from "../../../core/craft/engine/handling";
import { buildWorlds, nearAnswer, scoreOf, solveBest, type PlanInput } from "../../../core/craft/engine/plan";
import { resultValuer } from "../../../core/craft/engine/prices";
import type { ExitFacts } from "../../../core/craft/engine/restart";
import { bestPerBase } from "../../../core/craft/engine/startFacts";
import { makeState } from "../../../core/craft/engine/state";
import { planCraft, type CraftPlan } from "../../../core/craft/engine/verdict";
import { near, priced, testPrices, toyTarget } from "./fixtures";
import { magicHit, toyInput, toyPlan, white } from "./handCases";

/** One objective for the steps of a plan and for ranking starts: profit per unit of handling time. */

const PRICES = testPrices({ transmute: 1 });

/** Review finding 1: a miss that sells for more must not make its start look worse. */
function betterMisses(): void {
  const plan = (miss: number): CraftPlan => toyPlan({ spec: toyTarget({ junk: true }), prices: PRICES, starts: [white(priced(1)), magicHit(priced(41))], sale: { hit: priced(50), lesser: priced(miss) }, times: HANDLING });
  const routeOf = (p: CraftPlan, id: string): CraftPlan["routes"][number] => p.routes.find((r) => r.start.id === id)!;
  const [poor, good] = [routeOf(plan(1), "white"), routeOf(plan(5), "white")];
  near(poor.net!, 3, "a miss worth 1 is not worth the time of selling it");
  // 0.1 * 50 + 0.6 * 5 - 2 for 60 + 3 + 0.7 * 120 seconds
  near(good.net!, 6, "a miss worth 5 is");
  near(scoreOf(good), 6 / 147, "per second");
  assert.ok(scoreOf(good) > scoreOf(poor), "the better plan ranks higher");
  // 9 for 60 + 120 seconds beats 6 for 147
  assert.equal(plan(5).best!.start.id, "magic");
  assert.equal(plan(12).best!.start.id, "white", "10.2 per base: the misses now carry the white base past the magic one");
  assert.equal(bestPerBase(plan(5).routes, plan(5).best), null, "the winner also leaves the most per base");
}

/** Winner per hour and winner per base are two starts: both are named. */
function twoWinners(): void {
  const plan = (times: HandlingTimes): CraftPlan => toyPlan({ spec: toyTarget({ junk: true }), prices: PRICES, starts: [white(priced(1)), magicHit(priced(41))], sale: { hit: priced(50), lesser: priced(9) }, times });
  assert.equal(plan({ click: 1, reveal: 1, buy: 100, sell: 1 }).best!.start.id, "magic", "9 per base against 8.4");
  // white, misses dropped: 3 in 1 + 1 + 0.1 * 100 seconds; magic: 9 in 101
  const slow = plan({ click: 1, reveal: 1, buy: 1, sell: 100 });
  assert.equal(slow.best!.start.id, "white", "less per base, more per hour");
  near(slow.best!.net!, 3, "a miss worth 9 is dropped when selling it takes that long");
  assert.equal(bestPerBase(slow.routes, slow.best)!.start.id, "magic");
}

/** Item 0 -> 1 (sells for 20) -> 2 -> 3 -> 4 -> 5 (sells for 32), every step 1 div. */
function chainGraph(): Graph {
  const edge = (to: number): Edge => ({ action: { id: `step-${to}`, kind: "exalt", label: "step", materials: [] }, cost: 1, seconds: HANDLING.click, next: [to], p: [1], masks: null, reroll: null });
  const states = Array.from({ length: 6 }, () => makeState({ rarity: "R" }));
  return { states, index: new Map(), edges: states.map((_, i) => (i < 5 ? [edge(i + 1)] : [])), unpriced: [], unpricedNames: [] };
}

/** Review finding 2: the plan goes on past a sale of 20 when four more steps bring 32. */
function goesOn(): void {
  const graph = chainGraph();
  const facts: ExitFacts = { goal: "sell", sale: Float64Array.of(0, 20, 0, 0, 0, 32), acceptable: graph.states.map(() => false), extras: new Float64Array(6), runes: new Float64Array(6), buy: null, known: graph.states.map(() => null), timePrice: 0, times: HANDLING };
  const start = { state: 0, price: 10 };
  const sol = solveForRate(graph, facts, start, [solveAtRate(graph, facts, 0)]);
  const e = earningsOf(graph, sol, facts, start);
  near(e.perBase, 17, "32 - 10 - 5 steps");
  near(e.seconds, 60 + 5 * 3 + 120, "bought, five steps, sold");
  near(rateOf(e), 17 / 195, "per second");
  // where a base costs no time and a step a lot, stopping at 20 is right: 9 in 101 s against 17 in 501 s
  const slow: ExitFacts = { ...facts, times: { click: 100, reveal: 1, buy: 0, sell: 1 } };
  const slowGraph: Graph = { ...graph, edges: graph.edges.map((l) => l.map((x) => ({ ...x, seconds: 100 }))) };
  near(earningsOf(slowGraph, solveForRate(slowGraph, slow, start, [solveAtRate(slowGraph, slow, 0)]), slow, start).perBase, 9, "slow steps");
}

/** Review finding 7, and an owned item's time is free: its own profit counts, however long it takes. */
function owned(): void {
  const own = toyPlan({ prices: PRICES, starts: [magicHit(priced(40), true)], sale: { hit: priced(50) } });
  assert.equal(own.verdict.kind, "sell-as-is", "charged below what it sells for, it is still a sale and not a craft");
  const finish = toyPlan({ spec: toyTarget({ rare: true }), prices: testPrices({ regal: 1 }), starts: [magicHit(priced(50), true)], sale: { hit: priced(60) }, times: { click: 1e6, reveal: 1, buy: 1, sell: 1 } });
  assert.equal(finish.verdict.kind, "craft");
  near(finish.best!.net!, 9, "time does not count for an owned item");
}

const calls = (input: PlanInput): Array<{ id: string; start: string; turns: string | null }> => planCraft(input, { walks: 100 }).closeCalls!.map(({ id, start, turns }) => ({ id, start, turns }));

/** Only a reading that changes the start, the first step or the verdict is reported. */
function closeCalls(): void {
  const spec = toyTarget({ rare: true });
  const input = (ask: number): PlanInput => toyInput({ spec, prices: testPrices({ transmute: 1, regal: 1 }), starts: [white(priced(1)), magicHit(priced(ask))], sale: { hit: priced(100) } });
  assert.deepEqual(calls(input(1)), [], "a base that costs next to nothing is bought whatever the odds");
  // review finding 6: 0.1 * 25 - 2 is a gain, with half the odds a loss; the start and the step stay the same
  const thin = calls(toyInput({ prices: PRICES, starts: [white(priced(1))], sale: { hit: priced(25) } }));
  assert.deepEqual(thin, [{ id: "weights-half", start: "white", turns: "not worth crafting" }], "a gain that turns into a loss is a close call");
}

/** Trading twice as slow favours the start that sells less often. */
function timeReadings(): void {
  const spec = toyTarget();
  const input: PlanInput = { ...toyInput({ spec, prices: PRICES, starts: [white(priced(1)), magicHit(priced(41))], sale: {}, times: { click: 30, reveal: 1, buy: 20, sell: 20 } }), valuer: () => resultValuer(spec, () => priced(50)) };
  // white 3 in 20 + 30 + 2 s, magic 9 in 40 s: far apart, so no reading of the trading time matters
  assert.deepEqual(calls(input).filter((c) => c.id.startsWith("trading")), []);
  const flips = { ...input, starts: [white(priced(1)), magicHit(priced(47))] };
  // magic 3/40 = 0.075 beats 0.058, but with slow trading 3/80 = 0.0375 loses to 0.041
  assert.deepEqual(calls(flips).filter((c) => c.id.startsWith("trading")), [{ id: "trading-double", start: "white", turns: null }]);
}

/** Starting from the answer at other prices saves time and changes nothing, however far off it is. */
function warmStart(): void {
  const input = (hit: number): PlanInput => toyInput({ spec: toyTarget({ junk: true }), prices: PRICES, starts: [white(priced(1)), magicHit(priced(41))], sale: { hit: priced(hit), lesser: priced(5) }, times: HANDLING });
  const worlds = buildWorlds(input(50));
  for (const from of [22, 50, 500]) {
    const plans = new Map();
    const other = nearAnswer(solveBest(input(from), worlds, plans), plans);
    for (const hit of [10, 25, 50, 90]) {
      const [cold, warm] = [solveBest(input(hit), worlds)!, solveBest(input(hit), worlds, new Map(), other)!];
      assert.equal(warm.start.id, cold.start.id, `sells for ${hit}, from ${from}`);
      near(scoreOf(warm), scoreOf(cold), `sells for ${hit}, from ${from}`, 1e-6);
    }
  }
}

export function runObjectiveCases(): void {
  warmStart();
  betterMisses();
  twoWinners();
  goesOn();
  owned();
  closeCalls();
  timeReadings();
}
