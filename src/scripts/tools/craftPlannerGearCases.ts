/* Craft planner on weapons and armour: every class plans, the bone and faction-omen rules per class,
 * and a bow worked by hand. Imported by testCraftPlanner.ts. */
import assert from "node:assert/strict";
import type { CraftCatalog } from "../../core/tools/craftmoves/catalog";
import { boneSlotOf } from "../../core/tools/craftmoves/ruleTableAbyss";
import { ANCIENT_BONE, BONE } from "../../core/tools/planner/bones";
import { ESSENCE_OUTCOMES } from "../../core/tools/planner/essenceOutcomes";
import { plannerCatalog, plannerPool } from "../../core/tools/planner/load";
import { mat } from "../../core/tools/planner/methodKit";
import { planCraft } from "../../core/tools/planner/plan";
import { ARMOUR_CLASSES, PLANNER_CLASSES, WEAPON_CLASSES } from "../../lib/tools/plannerClasses";
import { planResponseSchema, type PlanRequest, type PlanResponse } from "../../lib/tools/craftPlannerContract";
import { fixturePrices, target } from "./plannerFixtures";
import { NOW } from "./testCraftPlannerGolden";

const planOf = (cat: CraftCatalog, itemClass: PlanRequest["itemClass"], base: string, targets: PlanRequest["targets"]): PlanResponse =>
  planResponseSchema.parse(planCraft({ itemClass, base, ilvl: 82, targets, includeUnverified: false, quality: null }, { cat, prices: fixturePrices(), exaltPerDivine: 250, league: "Test", now: NOW }));
const methods = (p: PlanResponse): string[] => p.steps.map((s) => s.method);
const billed = (p: PlanResponse): string[] => p.bill.map((l) => l.id);

/** Every offered class has bases, a pool on both sides, and a plan for one ordinary mod per side. */
function testEveryClassPlans(cat: CraftCatalog): void {
  const catalog = plannerCatalog(cat);
  assert.deepEqual(catalog.classes.map((c) => c.itemClass), [...PLANNER_CLASSES]);
  for (const c of catalog.classes) {
    assert.ok(c.bases.length > 0, `${c.itemClass} has bases`);
    const base = c.bases[0]!.name;
    const natural = plannerPool(c.itemClass, base, cat).families.filter((f) => f.source === "natural");
    const picks = (["prefix", "suffix"] as const).map((side) => natural.find((f) => f.side === side)!);
    const p = planOf(cat, c.itemClass, base, picks.map((f) => target(f.family, f.side, f.tiers[0]!.modId)));
    assert.ok(p.steps.length > 0 && p.totals.div != null, `${c.itemClass}: ${base} plans and is priced`);
  }
}

/** The planner's bone table and the craft-moves rule table are the same mapping. */
function testBones(): void {
  for (const cls of PLANNER_CLASSES) {
    const slot = boneSlotOf({ itemClass: cls, timeLost: false })?.slot;
    assert.equal(BONE[cls], `preserved${slot}`, cls);
    assert.equal(ANCIENT_BONE[cls], cls === "Jewels" ? undefined : `ancient${slot}`, cls);
  }
}

/** A magic bow with one wanted prefix, then the essence writes the other: nothing else is needed. */
function testBow(cat: CraftCatalog): void {
  const p = planOf(cat, "Bows", "Warmonger Bow", [target("LocalPhysicalDamagePercent", "prefix", "LocalIncreasedPhysicalDamagePercent6"), target("LocalPhysicalDamage", "prefix", "LocalAddedPhysicalDamage7")]);
  assert.deepEqual(methods(p), ["acquire-normal", "base-roll-aug-greater", "essence-greater:greater-essence-of-abrasion"]);
  // 8 prefix families; at floor 44 the %-physical family has tiers 5-8 left at item level 82, 6-8 are good
  assert.ok(Math.abs(p.steps[1]!.odds.point! - (1 / 8) * (3 / 4)) < 1e-9, `1/8 × 3/4, got ${p.steps[1]!.odds.point}`);
  const crafted = planOf(cat, "Bows", "Warmonger Bow", [target("DamageasExtraPhysical", "prefix", "EssenceDamageasExtraPhysical1")]);
  assert.ok(methods(crafted).includes("essence-perfect:perfect-essence-of-abrasion"), methods(crafted).join(", "));
}

/** Lich omens work with the Jawbone and the Collarbone, never on armour. */
function testFactionOmens(cat: CraftCatalog): void {
  const bow = planOf(cat, "Bows", "Warmonger Bow", [target("LocalColdPenetration", "prefix", "AbyssModGenWeaponKurgalPrefixColdPenetration")]);
  assert.ok(methods(bow).some((m) => m.startsWith("desecrate-blackblooded")) && billed(bow).includes(mat("preservedJawbone").id), methods(bow).join(", "));
  const boots = plannerPool("Boots", "Apostle Leggings", cat).families.find((f) => f.faction != null)!;
  const p = planOf(cat, "Boots", "Apostle Leggings", [target(boots.family, boots.side, boots.tiers[0]!.modId)]);
  const omens = [mat("omenTheLiege").id, mat("omenTheSovereign").id, mat("omenTheBlackblooded").id];
  assert.ok(billed(p).includes(mat("preservedRib").id) && !billed(p).some((id) => omens.includes(id)), billed(p).join(", "));
  assert.ok(p.feasibility.some((i) => i.rule === "reveal-pool" && /no faction omen steers/.test(i.message)), "the plan says the reveal can't be steered");
}

function testEssenceClasses(): void {
  const classes = new Set<string>(ESSENCE_OUTCOMES.map((r) => r.itemClass));
  for (const c of [...WEAPON_CLASSES, ...ARMOUR_CLASSES]) assert.ok(classes.has(c), `${c} has essence rows`);
  const keys = ESSENCE_OUTCOMES.map((r) => `${r.essenceId}|${r.itemClass}|${r.modId}`);
  assert.equal(new Set(keys).size, keys.length, "no row twice");
}

export function runGearCases(cat: CraftCatalog): void {
  testBones();
  testEssenceClasses();
  testBow(cat);
  testFactionOmens(cat);
  testEveryClassPlans(cat);
}
