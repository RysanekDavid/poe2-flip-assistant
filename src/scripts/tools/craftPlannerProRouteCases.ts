/* What a veteran does that the planner could not plan before 2026-12-28: buy a magic base that already
 * rolled the wanted mods, put a second crafted mod on with Astrid's Creativity, and write alloy mods on
 * weapons and armour. The routes are the creators' (docs/research/hot-item-routes.md).
 * Imported by testCraftPlanner.ts. */
import assert from "node:assert/strict";
import type { CraftCatalog } from "../../core/tools/craftmoves/catalog";
import { classifyText } from "../../core/tools/craftmoves/classify";
import { evaluateRules } from "../../core/tools/craftmoves/rules";
import { buildCtx, planCraft, PlanRejectedError } from "../../core/tools/planner/plan";
import { searchPlan } from "../../core/tools/planner/search";
import { canonical, craftedSlotUsed, junk, stateKey } from "../../core/tools/planner/state";
import { takesSocket } from "../../lib/tools/plannerClasses";
import type { PlanRequest, PlanResponse } from "../../lib/tools/craftPlannerContract";
import { fixturePrices, target } from "./plannerFixtures";
import { NOW } from "./testCraftPlannerGolden";

const deps = (cat: CraftCatalog) => ({ cat, prices: fixturePrices().set("astrids-creativity", 3.7).set("artificers", 0.01), exaltPerDivine: 250, league: "Test", now: NOW });

/** Catalog mod ids → plan targets. */
const wanted = (cat: CraftCatalog, ids: readonly string[]): PlanRequest["targets"] => ids.map((id) => target(cat.mods[id]!.family, cat.mods[id]!.side, id));
const request = (cat: CraftCatalog, itemClass: PlanRequest["itemClass"], base: string, ids: readonly string[], start?: PlanRequest["start"]): PlanRequest => ({ itemClass, base, ilvl: 82, targets: wanted(cat, ids), includeUnverified: false, quality: null, ...(start ? { start } : {}) });
const AUTO = { kind: "bought", carried: null, askDiv: null } as const;
const route = (p: PlanResponse): string[] => p.steps.map((s) => s.method);

const SWORD = ["LocalIncreasedPhysicalDamagePercent7", "LocalAddedPhysicalDamageTwoHand7", "EssenceAttackSkillLevel2H1"];
const STAFF = ["GlobalSpellGemsLevelTwoHandWeaponPrefix4", "MoreSpellDamageOnTwoHandWeapon6", "AlloyCastSpeedDamageAsExtraColdHybrid1"];

function testTwoCraftedRoutes(cat: CraftCatalog): void {
  const cases = [
    { req: request(cat, "Two Hand Swords", "Greatsword", SWORD, AUTO), first: "essence-greater:greater-essence-of-abrasion", second: "essence-perfect:perfect-essence-of-battle" },
    { req: request(cat, "Staves", "Chiming Staff", STAFF, AUTO), first: "essence-greater:greater-essence-of-sorcery", second: "alloy:transcendent-alloy" },
  ];
  for (const c of cases) {
    const p = planCraft(c.req, deps(cat));
    const r = route(p);
    const at = (prefix: string): number => r.findIndex((m) => m.startsWith(prefix));
    assert.equal(r[0], "acquire-bought-magic", `starts from a magic base: ${r.join(" > ")}`);
    assert.ok(at(c.first) > 0 && at("second-crafted-slot") > at(c.first) && at(c.second) > at("second-crafted-slot"), `Greater essence, Astrid's, then the second crafted mod: ${r.join(" > ")}`);
    assert.ok(!r.includes("fracture"), "no fracture is needed");
    assert.ok(p.start.kind === "bought" && p.start.askDiv == null && p.start.assumedDiv! > 0, "the plan says what it reckoned the base costs");
    assert.equal(p.totalsWithBase!.div, null, "and still no total without the real price");
    assert.ok(p.bill.some((l) => l.id === "astrids-creativity" && l.qty.point === 1), "one Astrid's Creativity on the bill");
    assert.equal(p.steps.at(-1)!.after.affixes.filter((a) => a.kind === "crafted").length, 2);
  }
}

function testCraftedLimits(cat: CraftCatalog): void {
  const impossible = (req: PlanRequest): string[] => {
    try {
      planCraft(req, deps(cat));
      return [];
    } catch (e: unknown) {
      if (!(e instanceof PlanRejectedError)) throw e;
      return e.issues.filter((i) => i.severity === "impossible").map((i) => i.rule);
    }
  };
  const two = ["AlloySpiritOnBoots1", "AlloySkillEffectDuration1"];
  assert.deepEqual(impossible(request(cat, "Boots", "Bangled Sandals", two)), [], "two alloy mods fit with Astrid's Creativity");
  assert.deepEqual(impossible(request(cat, "Boots", "Bangled Sandals", [...two, "AlloyTemporaryMinionSkillLimit1"])), ["one-crafted"], "three do not");
  assert.deepEqual(impossible(request(cat, "Sceptres", "Rattling Sceptre", ["AlloyPuppeteerStacks1", "AlloyMaximumElementalInfusions1"])), ["one-crafted"], "an Artificer's Orb names no sceptre");
  for (const c of ["Rings", "Amulets", "Belts", "Jewels", "Quivers", "Sceptres"]) assert.equal(takesSocket(c), false, `${c}: no socket to add`);
  for (const c of ["Two Hand Swords", "Wands", "Staves", "Foci", "Boots"]) assert.equal(takesSocket(c), true, c);
}

/** Two items that differ only in the socketed rune are different items, and only one takes another crafted mod. */
function testState(): void {
  const one = canonical({ rarity: "Rare", affixes: [junk("prefix", "crafted"), junk("suffix")], quality: 0, catalyst: null });
  const two = canonical({ ...one, extraCrafted: true });
  assert.notEqual(stateKey(one), stateKey(two));
  assert.deepEqual([craftedSlotUsed(one), craftedSlotUsed(two)], [true, false]);
}

/** The search stays exact with the new edges: the lazy and the eager run return the same plan. */
function testLazyEqualsEager(cat: CraftCatalog): void {
  for (const start of [undefined, AUTO]) {
    const { ctx } = buildCtx(request(cat, "Two Hand Swords", "Greatsword", SWORD, start), deps(cat));
    const [lazy, eager] = [searchPlan(ctx), searchPlan(ctx, undefined, null, "eager")].map((r) => r.moves.map((m) => m.methodId));
    assert.deepEqual(lazy, eager);
  }
}

/** Six wanted mods: only fractured rares, or the search leaves the server's time budget (7,330 states with magic bases). */
function testSixTargetsStayFast(cat: CraftCatalog): void {
  const six = ["IncreasedLife7", "IncreasedMana7", "IncreasedAccuracy7", "FireResist6", "ColdResist6", "LightningResist6"];
  const { ctx } = buildCtx(request(cat, "Gloves", "Stocky Mitts", six, AUTO), deps(cat));
  const r = searchPlan(ctx);
  assert.equal(r.moves[0]!.bought?.rarity, "Rare");
  assert.ok(r.expanded < 2500, `${r.expanded} states`);
}

/** The guessed base price rests on live prices only: with one missing the plan says nothing instead of a made-up figure. */
function testNoGuessWithoutPrices(cat: CraftCatalog): void {
  const d = deps(cat);
  for (const id of [...d.prices.keys()]) if (/transmutation|augmentation|^transmute$|^aug$/.test(id)) d.prices.delete(id);
  const p = planCraft(request(cat, "Two Hand Swords", "Greatsword", SWORD, AUTO), d);
  assert.ok(p.start.kind === "bought" && p.start.assumedDiv === null, "no invented 10 div per orb");
}

/** Craft moves reads the same rule off a pasted item. */
function testPastedItem(cat: CraftCatalog): void {
  const paste = (rune: string): string =>
    ["Item Class: Two Hand Swords", "Rarity: Rare", "Doom Edge", "Greatsword", "--------", "Item Level: 82", "--------", ...(rune ? [rune, "--------"] : []), "Adds 30 to 50 Physical Damage (crafted)", "12% increased Attack Speed"].join("\n");
  const legal = (text: string): { cap: number; ok: boolean } => {
    const state = classifyText(text, cat)!.state;
    return { cap: state.craftedCap, ok: evaluateRules(state).moves.some((m) => m.id === "essence-perfect") };
  };
  assert.deepEqual(legal(paste("")), { cap: 1, ok: false }, "one crafted mod fills a plain item");
  assert.deepEqual(legal(paste("Can have 1 additional Crafted Modifiers (rune)")), { cap: 2, ok: true }, "Astrid's Creativity leaves room for one more");
}

export function runProRouteCases(cat: CraftCatalog): void {
  testState();
  testCraftedLimits(cat);
  testTwoCraftedRoutes(cat);
  testLazyEqualsEager(cat);
  testSixTargetsStayFast(cat);
  testNoGuessWithoutPrices(cat);
  testPastedItem(cat);
}
