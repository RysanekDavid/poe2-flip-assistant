/* Craft planner, starting over instead of repairing: white bases rolled with Transmutation and
 * Augmentation, Alchemy on white jewels, one slam per base, and the soft limit on white bases.
 * Odds are checked by hand from the pool. Imported by testCraftPlanner.ts. */
import assert from "node:assert/strict";
import type { CraftCatalog } from "../../core/tools/craftmoves/catalog";
import { mat } from "../../core/tools/planner/methodKit";
import { movesFrom } from "../../core/tools/planner/methods";
import { buildCtx, planCraft } from "../../core/tools/planner/plan";
import { excessBaseCost, WHITE_BASE_LIMIT } from "../../core/tools/planner/rank";
import { junk } from "../../core/tools/planner/state";
import type { Move, PlanAffix, PlanCtx, PlanState } from "../../core/tools/planner/types";
import { planResponseSchema, type PlanRequest, type PlanResponse } from "../../lib/tools/craftPlannerContract";
import { fixturePrices, target } from "./plannerFixtures";
import { NOW } from "./testCraftPlannerGolden";

const deps = (cat: CraftCatalog) => ({ cat, prices: fixturePrices(), exaltPerDivine: 250, league: "Test", now: NOW });
const planOf = (cat: CraftCatalog, req: PlanRequest): PlanResponse => planResponseSchema.parse(planCraft(req, deps(cat)));
const ctxOf = (cat: CraftCatalog, req: PlanRequest): PlanCtx => buildCtx(req, deps(cat)).ctx;
const NORMAL: PlanState = { rarity: "Normal", affixes: [], quality: 0, catalyst: null };
const offered = (ctx: PlanCtx, state: PlanState, id: RegExp): Move[] => movesFrom(state, ctx).map((m) => m.move).filter((m) => id.test(m.methodId));
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
const qty = (m: Move, id: string): number => m.uses.find((u) => u.mat.id === id)?.qty.point ?? 0;

const request = (itemClass: PlanRequest["itemClass"], base: string, targets: PlanRequest["targets"], start?: PlanRequest["start"]): PlanRequest => ({
  itemClass, base, ilvl: 80, targets, includeUnverified: false, quality: null, ...(start ? { start } : {}),
});
const LIFE = target("IncreasedLife", "prefix", "IncreasedLife6");
const FIRE = target("FireResistance", "suffix", "FireResist5");
const LIGHTNING = target("LightningResistance", "suffix", "LightningResist5");

/** Families of a side that can roll at this item level: the hand count behind the odds. */
const rollable = (ctx: PlanCtx, side: "prefix" | "suffix"): number[][] =>
  Object.values(ctx.combo[side]).map((tiers) => Object.values(tiers).filter((level) => level <= ctx.base.ilvl)).filter((levels) => levels.length > 0);

/** Every miss takes the next white base: 1/p tries, 1/p − 1 extra bases, never an Annulment. */
function testBaseRoll(cat: CraftCatalog): void {
  const ctx = ctxOf(cat, request("Rings", "Ruby Ring", [LIFE]));
  const levels = Object.values(ctx.combo.prefix.IncreasedLife!).filter((l) => l <= 80);
  const share = levels.filter((l) => l >= ctx.targets[0]!.level).length / levels.length;
  const [p, s] = [rollable(ctx, "prefix").length, rollable(ctx, "suffix").length];
  const alone = offered(ctx, NORMAL, /^base-roll-transmute$/)[0]!;
  assert.ok(near(alone.odds.point!, share / (p + s)), `Transmute alone: any of ${p + s} families, got ${alone.odds.point}`);
  assert.equal(alone.next.affixes.length, 1, "nothing else on the item");
  const both = offered(ctx, NORMAL, /^base-roll-aug$/)[0]!;
  assert.ok(near(both.odds.point!, share / p), `with the Augmentation a prefix is certain: one of ${p}, got ${both.odds.point}`);
  assert.deepEqual(both.next.affixes.map((a) => a.side).sort(), ["prefix", "suffix"], "the other side then holds a throwaway");
  for (const m of [alone, both]) {
    assert.ok(near(m.bases!.point, 1 / m.odds.point! - 1) && near(qty(m, "transmute"), 1 / m.odds.point!), "a base and a Transmutation per try");
    assert.equal(qty(m, mat("annul").id), 0, "a miss is never repaired");
  }
  assert.equal(offered(ctxOf(cat, request("Rings", "Dusk Ring", [LIFE])), NORMAL, /^base-roll/).length, 0, "an allowance base has no planned magic route");
}

/** Two draws per side on a 2 + 2 jewel. */
function testAlchemyRoll(cat: CraftCatalog): void {
  const one = target("CriticalStrikeMultiplier", "suffix", "JewelCriticalDamage");
  const ctx = ctxOf(cat, request("Jewels", "Sapphire", [one]));
  const n = rollable(ctx, "suffix").length;
  const m = offered(ctx, NORMAL, /^alchemy-roll$/)[0]!;
  assert.ok(near(m.odds.point!, 2 / n), `two of ${n} suffix families are drawn: 2/${n}, got ${m.odds.point}`);
  assert.equal(m.next.affixes.length, 4, "a full rare: the wanted mod and three throwaways");
  assert.equal(offered(ctxOf(cat, request("Rings", "Ruby Ring", [LIFE])), NORMAL, /^alchemy-roll$/).length, 0, "no source for the split on a 3 + 3 item");
}

const landed = (kind: PlanAffix["kind"]): PlanAffix => ({ ...junk("suffix"), kind, target: 1 });

function testSlamOnceGate(cat: CraftCatalog): void {
  const rare = (kind: PlanAffix["kind"]): PlanState => ({ rarity: "Rare", affixes: [landed(kind), junk("suffix")], quality: 0, catalyst: null });
  const at = (start?: PlanRequest["start"]): PlanCtx => ctxOf(cat, request("Rings", "Ruby Ring", [LIFE, FIRE], start));
  const count = (ctx: PlanCtx, state: PlanState): number => offered(ctx, state, /^slam-once-prefix/).length;
  assert.ok(count(at(), rare("explicit")) > 0, "a cheap clean item: one slam, or the next base");
  assert.equal(count(at(), rare("fractured")), 0, "never throw away a base the plan fractured itself");
  assert.ok(count(at({ kind: "bought", carried: null, askDiv: 2 }), rare("fractured")) > 0, "a bought fractured base has a price to weigh");
  assert.equal(count(at({ kind: "bought", carried: [{ ref: 1, fractured: false }], askDiv: null }), rare("explicit")), 0, "no advice to throw away the player's own base of unknown price");
  assert.equal(count(at({ kind: "bought", carried: null, askDiv: null }), rare("fractured")), 0, "nor a fractured rare nobody priced");
  assert.ok(count(at({ kind: "bought", carried: null, askDiv: null }), rare("explicit")) > 0, "a magic base the planner picked is replaceable at the price it assumed (assumedDiv)");
  const move = offered(at(), rare("explicit"), /^slam-once-prefix-exalt$/)[0]!;
  assert.ok(near(move.restartP!, move.odds.point!) && qty(move, "exalted") === 1, "one Exalt, a miss restarts");
}

/** A restart divides the dear end by the low end of the odds: a one-try step only wins when the shown totals agree. */
function testRestartRisk(cat: CraftCatalog): void {
  const boots = request("Boots", "Studded Sandals", [target("StunThreshold", "suffix", "StunThreshold4"), target("ItemFoundRarityIncrease", "suffix", "ItemFoundRarityIncrease3"), target("Intelligence", "suffix", "Intelligence5")], { kind: "bought", carried: [{ ref: 1, fractured: true }], askDiv: 1 });
  const p = planOf(cat, { ...boots, ilvl: 82 });
  assert.ok(!p.steps.some((s) => s.method.startsWith("slam-once")), `the repaired slam is cheaper with bases and risk counted: ${p.steps.map((s) => s.method).join(", ")}`);
  const own = planOf(cat, { ...boots, ilvl: 82, start: { kind: "bought", carried: null, askDiv: 1 } });
  assert.ok(own.start.kind === "bought" && own.start.rarity === "Magic" && own.steps.some((x) => x.method.startsWith("slam-once")), "left to choose at the same price, it buys magic bases and starts over on a miss");
  assert.ok(own.totalsWithBase!.div!.point < p.totalsWithBase!.div!.point && own.totalsWithBase!.div!.high < p.totalsWithBase!.div!.high, "because every base included that is cheaper, in the bad case too");
}

/** A clean start may buy a rare for its fractured mod: nobody gave its price, so no step may throw it away. */
function testAnchoredNotDiscarded(cat: CraftCatalog): void {
  const ctx = ctxOf(cat, request("Rings", "Ruby Ring", [LIFE, FIRE]));
  const anchored: PlanState = { rarity: "Rare", affixes: [{ ...junk("suffix"), kind: "fractured" }, junk("suffix")], quality: 0, catalyst: null };
  assert.equal(offered(ctx, anchored, /-once/).length, 0, "no one-try step on a bought fractured rare");
  assert.ok(offered(ctx, anchored, /^desecrate-/).length > 0, "the desecration is still offered, with repairs");
}

/** Life and Mana both wanted: landing the other one is not an item to throw away. */
function testOtherWantedKept(cat: CraftCatalog): void {
  const ctx = ctxOf(cat, request("Rings", "Ruby Ring", [LIFE, target("IncreasedMana", "prefix", "IncreasedMana8"), FIRE]));
  const rare: PlanState = { rarity: "Rare", affixes: [junk("suffix")], quality: 0, catalyst: null };
  const text = (m: Move): string => m.steps.at(-1)!.do;
  assert.match(text(offered(ctx, rare, /^slam-once-prefix-exalt$/)[0]!), /other wanted mod instead → keep the item/);
  assert.match(text(offered(ctx, NORMAL, /^base-roll-aug$/)[0]!), /other wanted mod instead → keep the item/);
  assert.ok(!/keep the item/.test(text(offered(ctxOf(cat, request("Rings", "Ruby Ring", [LIFE, FIRE])), rare, /^slam-once-prefix-exalt$/)[0]!)), "nothing else to keep");
}

/** A player's cheap ring: no Annulment for a throwaway white base, no Omen of Light for a tier-3 roll. */
function testCheapRing(cat: CraftCatalog): void {
  const p = planOf(cat, request("Rings", "Sapphire Ring", [LIFE, FIRE, LIGHTNING]));
  const ids = p.bill.map((l) => l.id);
  assert.ok(!ids.includes(mat("annul").id) && !ids.includes(mat("omenLight").id), `cheap goal, cheap materials: ${ids.join(", ")}`);
  assert.ok(p.start.kind === "clean" && p.start.bases!.point > 1 && p.start.bases!.point <= WHITE_BASE_LIMIT, "it says how many white bases that takes");
  // easier resistances make the item cheaper still: now one slam per base beats a repaired one, risk counted
  const easy = planOf(cat, request("Rings", "Sapphire Ring", [LIFE, target("FireResistance", "suffix", "FireResist2"), target("LightningResistance", "suffix", "LightningResist2")]));
  const miss = easy.steps.at(-1)!.instructions.at(-1)!;
  assert.match(miss.do, /stop here and start over on a new base \(about \d+ bases per hit\)\.$/);
  assert.deepEqual(miss.retryTo, { phase: easy.steps[0]!.phase, step: 1 });
}

/** Past the limit each further base ranks like an Annulment, so a repairable plan never asks for thousands of bases. */
function testBaseLimit(cat: CraftCatalog): void {
  assert.equal(excessBaseCost(WHITE_BASE_LIMIT), 0);
  assert.ok(excessBaseCost(WHITE_BASE_LIMIT + 10) > excessBaseCost(WHITE_BASE_LIMIT + 1));
  const belt = request("Belts", "Heavy Belt", [target("IncreasedLife", "prefix", "IncreasedLife9"), target("FireResistance", "suffix", "FireResist6"), target("ColdResistance", "suffix", "ColdResist6"), target("ChaosResistance", "suffix", "ChaosResist4")]);
  const p = planOf(cat, belt);
  assert.ok(p.start.kind === "clean" && p.start.bases!.point <= WHITE_BASE_LIMIT, `white bases: ${p.start.kind === "clean" ? p.start.bases!.point : "?"}`);
}

export function runRollCases(cat: CraftCatalog): void {
  testBaseRoll(cat);
  testAlchemyRoll(cat);
  testSlamOnceGate(cat);
  testRestartRisk(cat);
  testAnchoredNotDiscarded(cat);
  testOtherWantedKept(cat);
  testCheapRing(cat);
  testBaseLimit(cat);
}
