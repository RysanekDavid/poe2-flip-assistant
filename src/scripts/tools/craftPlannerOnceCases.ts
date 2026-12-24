/* Craft planner one-try desecration: on a cheap base a miss is not worth an Omen of Light, so the plan
 * starts over on a new base; on a dear one it is; without a price the choice is not offered.
 * Imported by testCraftPlanner.ts. */
import assert from "node:assert/strict";
import type { CraftCatalog } from "../../core/tools/craftmoves/catalog";
import { mat } from "../../core/tools/planner/methodKit";
import { planCraft } from "../../core/tools/planner/plan";
import { planResponseSchema, type PlanRequest, type PlanResponse } from "../../lib/tools/craftPlannerContract";
import { fixturePrices, target } from "./plannerFixtures";
import { NOW } from "./testCraftPlannerGolden";

/** A magic ring with one attack flat, rarity by essence, any second flat: the budget creators' ring. */
const budgetRing = (askDiv: number | null): PlanRequest => ({
  itemClass: "Rings",
  base: "Gold Ring",
  ilvl: 75,
  targets: [target("LightningDamage", "prefix", "AddedLightningDamage9"), target("ItemFoundRarityIncrease", "suffix", "ItemFoundRarityIncrease3")],
  groups: [{ side: "prefix", need: 1, candidates: [{ family: "ColdDamage", minModId: "AddedColdDamage4" }, { family: "FireDamage", minModId: "AddedFireDamage4" }, { family: "PhysicalDamage", minModId: "AddedPhysicalDamage4" }] }],
  start: { kind: "bought", carried: [{ ref: 0, fractured: false }], askDiv },
  includeUnverified: false,
  quality: null,
});

const planOf = (cat: CraftCatalog, askDiv: number | null): PlanResponse =>
  planResponseSchema.parse(planCraft(budgetRing(askDiv), { cat, prices: fixturePrices(), exaltPerDivine: 250, league: "Test", now: NOW }));

const LIGHT = mat("omenLight").id;

/** By hand: every base gets the whole work once, so each step's one-base quantity is divided by the reveal chance. */
function testCheapBase(cat: CraftCatalog): void {
  const p = planOf(cat, 0.15);
  const last = p.steps.at(-1)!;
  assert.match(last.method, /^desecrate-.*-once$/, `one try per base: ${p.steps.map((s) => s.method).join(", ")}`);
  const hit = last.odds.point!;
  assert.ok(hit > 0 && hit < 1 && last.restartP === hit);
  assert.ok(!p.bill.some((l) => l.id === LIGHT), "no Omen of Light on the bill");
  const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
  for (const s of p.steps) for (const m of s.materials) if (m.id !== mat("omenAbyssalEchoes").id) assert.ok(near(m.qty.point, 1 / hit), `${m.id}: one per base, ${1 / hit} bases`);
  assert.ok(near(p.start.kind === "bought" ? p.start.buys.point : 0, 1 / hit), "the bases bought are counted");
  // the band comes from the reveal chance once, not twice
  const bone = last.materials.find((m) => /collarbone/.test(m.id))!;
  assert.ok(near(bone.qty.low, 1 / last.odds.high!) && near(bone.qty.high, 1 / last.odds.low!), "quantity band = 1 / the odds band");
  const miss = last.instructions.at(-1)!;
  assert.match(miss.do, /stop here and start over on a new base \(about \d+ bases per hit\)\.$/);
  assert.deepEqual(miss.retryTo, { phase: p.steps[0]!.phase, step: 1 });
}

function testDearAndUnpricedBase(cat: CraftCatalog): void {
  for (const [ask, why] of [[65, "a 65 div base is dearer than an Omen of Light"], [null, "an unknown price: no advice to throw the base away"]] as const) {
    const p = planOf(cat, ask);
    assert.ok(!p.steps.some((s) => s.method.endsWith("-once")) && p.bill.some((l) => l.id === LIGHT), `${why}: ${p.steps.map((s) => s.method).join(", ")}`);
  }
}

export function runOnceCases(cat: CraftCatalog): void {
  testCheapBase(cat);
  testDearAndUnpricedBase(cat);
}
