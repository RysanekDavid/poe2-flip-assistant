import assert from "node:assert/strict";
import { createActionCtx, legalActions } from "../../../core/craft/engine/actions";
import { compileTarget } from "../../../core/craft/engine/compile";
import type { HandlingTimes } from "../../../core/craft/engine/handling";
import type { Goal } from "../../../core/craft/engine/restart";
import { resultValuer, type EngineQuote, type MaterialPrices } from "../../../core/craft/engine/prices";
import type { PlanInput, StartOption } from "../../../core/craft/engine/plan";
import { PESSIMISTIC_RULES } from "../../../core/craft/engine/ruleOptions";
import { makeState, stateKey } from "../../../core/craft/engine/state";
import type { TargetSpec } from "../../../core/craft/engine/target";
import { planCraft, type CraftPlan } from "../../../core/craft/engine/verdict";
import { near, priced, testPrices, TOY_CATALOG, TOY_WEIGHTS, toyTarget, unpriced } from "./fixtures";

/** Cases small enough to work out on paper. The toy pool gives the wanted mod one roll in ten. */

export const white = (price: EngineQuote): StartOption => ({ id: "white", label: "white", ilvl: 82, state: makeState({ rarity: "N" }), price });
export const magicHit = (price: EngineQuote, owned = false): StartOption => ({ id: owned ? "own" : "magic", label: "magic with the wanted mod", ilvl: 82, state: makeState({ rarity: "M", prefix: ["k"] }), price, owned });

export interface Toy {
  spec?: TargetSpec;
  prices: MaterialPrices;
  starts: readonly StartOption[];
  sale: Readonly<Record<string, EngineQuote>>;
  goal?: Goal;
  buyFinished?: EngineQuote;
  times?: HandlingTimes;
}

/** Almost no handling: the plan with the most money per base wins, which is easy to work out by hand. */
const QUICK: HandlingTimes = { click: 1e-6, reveal: 1e-6, buy: 1, sell: 1e-6 };

export const toyInput = ({ spec = toyTarget(), prices, starts, sale, goal = "sell", buyFinished, times = QUICK }: Toy): PlanInput => ({ cat: TOY_CATALOG, spec, weights: TOY_WEIGHTS, goal, prices, starts, valuer: () => resultValuer(spec, (id) => sale[id] ?? unpriced(id)), times, ...(buyFinished ? { buyFinished } : {}),
});

export const toyPlan = (toy: Toy): CraftPlan => planCraft(toyInput(toy), { closeCalls: false, walks: 4_000 });

function distribution(): void {
  const spec = toyTarget();
  const ctx = createActionCtx(compileTarget({ cat: TOY_CATALOG, spec, weights: TOY_WEIGHTS }), PESSIMISTIC_RULES);
  const chanceOf = (id: string): number => {
    const a = legalActions(ctx, makeState({ rarity: "N" })).find((x) => x.id === id);
    assert.ok(a && a.result.kind === "rolled", id);
    return a.result.outcomes.filter((o) => stateKey(o.state).includes("|k|")).reduce((n, o) => n + o.p, 0);
  };
  near(chanceOf("transmute.base"), 0.1, "no floor: 100 of 1,000");
  // the junk family sits wholly below the floor and still keeps its best tier: 100 of 700
  near(chanceOf("transmute.perfect"), 1 / 7, "soft floor");
}

function restartCases(): void {
  // 2 div a try, one hit in ten, sold for 50: 3 left per base
  const plain = toyPlan({ prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: { hit: priced(50) } });
  assert.equal(plain.verdict.kind, "craft");
  near(plain.best!.net!, 3, "per base");
  near(plain.stats!.meanBases, 10, "bases per item sold", 0.6);
  near(plain.facts[0]!.basesPerFinished!, 10, "bases per finished item");
  near(plain.facts[0]!.moneyNeeded.mean, 20, "money to the first sale", 1);
  near(plain.facts[0]!.perDiv!, 1.5, "3 earned on 2 spent");
  near(plain.facts[0]!.toOneSale!.bases, 10, "bases up to a sale");
  // sold for 50 at 2 a try: a loss when the first 25 tries all miss
  near(plain.facts[0]!.toOneSale!.lossChance, 0.9 ** 25, "chance of a loss", 0.02);
  // annul + augment for 1 repeats the roll at half the price of a base: 2 + 0.9 * 10 spent
  const repair = toyPlan({ prices: testPrices({ transmute: 1, annul: 0.4, aug: 0.6 }), starts: [white(priced(1))], sale: { hit: priced(50) } });
  near(repair.best!.net!, 39, "repairing the base", 1e-3);
  near(repair.best!.earnings!.sold, 1, "no base is wasted", 1e-3);
}

function missesKeepValue(): void {
  // per base: 0.1 * 50 + 0.6 * 5 - 2
  const sold = toyPlan({ spec: toyTarget({ junk: true }), prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: { hit: priced(50), lesser: priced(5) } });
  near(sold.best!.net!, 6, "a miss worth 5 is sold");
  near(sold.stats!.typicalMiss!, 5, "typical miss");
}

function ownedItems(): void {
  const prices = testPrices({ transmute: 1 });
  const own = toyPlan({ prices, starts: [magicHit(priced(50), true)], sale: { hit: priced(50) } });
  assert.equal(own.verdict.kind, "sell-as-is");
  near(own.best!.net!, 0, "an owned base is charged at its sale value");
  // finishing it costs 1 and brings 60: 60 - 1 - 50 given up
  const finish = toyPlan({ spec: toyTarget({ rare: true }), prices: testPrices({ regal: 1 }), starts: [magicHit(priced(50), true)], sale: { hit: priced(60) } });
  near(finish.best!.net!, 9, "crafting on an owned base gives up its sale");
}

function unknownPrices(): void {
  const prices = testPrices({ transmute: 1 });
  const noSale = toyPlan({ prices, starts: [white(priced(1))], sale: {} });
  assert.equal(noSale.verdict.kind, "unknown", "no sale price, no verdict");
  if (noSale.verdict.kind === "unknown") near(noSale.verdict.breakEven!.value, 20, "break-even sale: 2 / 0.1", 0.05);
  const noStart = toyPlan({ prices, starts: [white(unpriced("white base"))], sale: { hit: priced(50) } });
  assert.equal(noStart.verdict.kind, "unknown", "no base price, no verdict");
  // the most the base may cost: 0.1 * 50 - 1
  if (noStart.verdict.kind === "unknown") near(noStart.verdict.breakEven!.value, 4, "break-even base");
  const noMaterial = toyPlan({ prices: testPrices({}), starts: [white(priced(1))], sale: { hit: priced(50) } });
  assert.equal(noMaterial.verdict.kind, "unknown", "no orb price, no verdict");
  assert.ok(noMaterial.unpriced.includes("transmute"));
  // with only the transmute priced, a free better orb could still pay: that is not a "no" either
  const hidden = toyPlan({ prices, starts: [white(priced(1))], sale: { hit: priced(5) } });
  assert.equal(hidden.verdict.kind, "unknown", "an unpriced orb could change the answer");
  // a cap the priced items just fit under: the question can't be answered, and the "no" says so
  const stateCap = hidden.worlds.get(82)!.graph.states.length;
  const cramped = planCraft({ ...toyInput({ prices, starts: [white(priced(1))], sale: { hit: priced(5) } }), stateCap }, { closeCalls: false, walks: 100 }).verdict;
  assert.ok(cramped.kind === "skip" && cramped.unchecked.length > 0, "the unpriced orbs are named as unchecked");
  const all = testPrices({ transmute: 1 }, 1_000);
  const noLesser = toyPlan({ spec: toyTarget({ junk: true }), prices: all, starts: [white(priced(1))], sale: { hit: priced(5) } });
  assert.equal(noLesser.verdict.kind, "unknown", "a no must hold whatever the unpriced misses bring");
  // 0.1 * 5 + 0.6 * x = 2
  if (noLesser.verdict.kind === "unknown") near(noLesser.verdict.breakEven!.value, 2.5, "break-even miss", 0.02);
  const never = toyPlan({ prices: all, starts: [white(priced(1))], sale: { hit: priced(5) } });
  assert.ok(never.verdict.kind === "skip" && never.verdict.unchecked.length === 0, "everything priced and nothing pays");
}

function ownUse(): void {
  const base = { prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: {}, goal: "own-use" as const };
  const craft = toyPlan({ ...base, buyFinished: priced(25) });
  assert.equal(craft.verdict.kind, "craft");
  near(craft.best!.net!, -20, "ten tries at 2", 1e-3);
  const dear = { ...base, prices: testPrices({ transmute: 1 }, 1_000) };
  assert.equal(toyPlan({ ...dear, buyFinished: priced(15) }).verdict.kind, "buy", "never dearer than buying");
  assert.equal(toyPlan({ ...base, buyFinished: priced(15) }).verdict.kind, "unknown", "an unpriced orb could make the craft cheaper than buying");
  // round 4, finding 1: six misses in ten sell, but the plan and its cost never count on it, whatever they bring
  for (const lesser of [1, 2, 3.3, 3.4, 5]) {
    const { net, spent } = toyPlan({ ...dear, spec: toyTarget({ junk: true }), sale: { lesser: priced(lesser) }, buyFinished: priced(25) }).best!;
    near(net!, -20, `misses at ${lesser}`, 1e-3);
    near(spent!.money, 20, `money at ${lesser}`, 1e-3);
    near(spent!.misses.money, 6 * lesser, `stated beside it at ${lesser}`, 1e-3);
  }
  const open = toyPlan({ ...base, buyFinished: unpriced("finished item") });
  assert.equal(open.verdict.kind, "unknown", "no price to compare with");
  if (open.verdict.kind === "unknown") near(open.verdict.breakEven!.value, 20, "craft if it costs more than this", 1e-3);
}

export function runHandCases(): void {
  distribution();
  restartCases();
  missesKeepValue();
  ownedItems();
  unknownPrices();
  ownUse();
}
