import assert from "node:assert/strict";
import { buildWorld } from "../../../core/craft/engine/plan";
import type { DocStep, PlanDocument } from "../../../core/craft/engine/planDocument";
import { describeItem } from "../../../core/craft/engine/report";
import { makeState } from "../../../core/craft/engine/state";
import { seededRandom } from "../../../core/craft/engine/walks";
import { paidCurve, weaponValuer } from "../../../core/craft/engine/weaponValue";
import { sitePhysicalDps } from "../../../core/craft/pricing/weaponDps";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { documentOf } from "./documentCases";
import { near } from "./fixtures";
import { inputOf, magicTop, saleOf, white } from "./weaponCases";

/** Round 6: whatever a sale price counts on is a step, a rule, a material and part of the budget. */

const RUNES = ["artificers", "greater-iron-rune"];

const isSale = (s: DocStep): boolean => s.stop === "sell" && s.item.rarity === "rare";

function runesAreAStep(doc: PlanDocument): void {
  const { steps } = doc.plan!;
  const filling = steps.filter((s) => s.action?.id === "socket.before-sale");
  assert.ok(filling.length > 0, "some bows are sold with runes");
  for (const s of filling) {
    assert.ok(s.item.freeSockets > 0 && s.outcomes.every((o) => o.item.freeSockets === 0) && s.leads!.length === 1, `${s.id}: the runes go into free sockets`);
    assert.deepEqual(s.action!.materials.map((m) => [m.id, m.qty]).sort(), RUNES.map((id) => [id, s.item.freeSockets]), `${s.id}: one of each per socket`);
    const sale = steps.find((x) => x.id === s.leads![0]!.next.stepId)!;
    assert.ok(isSale(sale), `${s.id}: then the item is sold`);
    near(sale.sellNow! - s.sellNow!, s.action!.cost, `${s.id}: once in, the runes are paid for`, 0.01);
  }
  for (const { group } of steps) assert.ok(!/free sockets?; no free socket/.test(group?.rule ?? ""), group?.rule);
  for (const s of steps.filter(isSale)) assert.equal(s.item.freeSockets, 0, `${s.id}: no bow is sold with a free socket and no word about it`);
}

function budgetHoldsEverything(doc: PlanDocument): void {
  const listed = new Set(doc.prices.materials.map((m) => m.id));
  for (const s of doc.starts.filter((x) => x.moneyNeeded)) {
    for (const id of [...RUNES, "divine"]) assert.ok(listed.has(id) && s.materials!.some((m) => m.id === id && m.used > 0), `${s.id}: ${id} is a material with a price`);
    const materials = s.materials!.reduce((n, m) => n + m.cost!, 0);
    near(materials + s.price.value! * s.basesPerSale!, s.moneyNeeded!.mean, `${s.id}: bases and materials make up the money needed`, 0.01 * s.moneyNeeded!.mean);
  }
}

function divinesHaveARule(doc: PlanDocument): void {
  const rolled = doc.plan!.steps.filter((s) => s.rollAgain);
  assert.ok(rolled.length > 0 && rolled.every(isSale), "Divine Orbs are used on items about to be sold");
  for (const { id, rollAgain: r } of rolled) {
    assert.ok(r!.material.id === "divine" && r!.used > 0, id);
    for (const { below } of r!.rules) assert.ok(r!.text.includes(`under ${below} physical DPS`), `${id}: the sentence names each limit`);
  }
}

/** The published limit followed on whole-number rolls brings what the plan counts on, with as many orbs as it says. */
function ruleCanBeFollowed(cat: CraftCatalog): void {
  const sale = saleOf(cat, {});
  const { target } = buildWorld(inputOf(cat, sale, [])).ctx;
  const state = makeState({ rarity: "R", prefix: ["pp1", "fp:c"], suffix: ["aa:d"] });
  const value = weaponValuer({ ...sale, target })(state);
  const prep = value.prep!();
  assert.equal(prep.rolls.length, 1, "each of its mods has one tier");
  const [rule] = prep.rolls;
  const idOf = (classId: string): string => [...target.families.flatMap((f) => f.tiers), ...target.writes].find((x) => x.classId === classId)!.modId;
  const stats = [idOf("pp1"), target.writes.find((w) => w.classId === "fp")!.modId, idOf("aa")].flatMap((id) => cat.mods[id]!.stats);
  const random = seededRandom(8);
  const roll = (): number => {
    const sum = new Map<string, number>();
    for (const s of stats) sum.set(s.id, (sum.get(s.id) ?? 0) + s.min + Math.floor(random() * (s.max - s.min + 1)));
    const of = (id: string): number => sum.get(id) ?? 0;
    return sitePhysicalDps(sale.base, { physicalPct: of("local_physical_damage_+%"), flatMin: of("local_minimum_added_physical_damage"), flatMax: of("local_maximum_added_physical_damage"), attackSpeedPct: of("local_attack_speed_+%"), runePhysicalPct: 2 * sale.rune.physicalPct, quality: 20 });
  };
  const paid = paidCurve({ ...sale, target });
  const sales = 40_000;
  let [orbs, left] = [0, 0];
  for (let n = 0; n < sales; n++) {
    let dps = roll();
    for (; dps < rule!.below; dps = roll()) orbs++;
    left += paid(dps, [])!;
  }
  near(orbs / sales, rule!.used, "Divine Orbs per bow", 0.03 * rule!.used);
  near(left / sales - orbs / sales - 2 * sale.rune.cost, value.value!, "what is left of the sale", 0.01 * value.value!);
}

function wording(cat: CraftCatalog): void {
  const { target } = buildWorld(inputOf(cat, saleOf(cat, {}), [])).ctx;
  const label = (more: Partial<Parameters<typeof makeState>[0]>): string => describeItem(target, makeState({ rarity: "R", prefix: ["pp1"], suffix: ["as"], ...more }));
  assert.match(label({}), /2 free sockets$/);
  assert.match(label({ maxSuffix: 4, sockets: 1 }), /Serle's Triumph socketed; one free socket$/);
  assert.match(label({ maxSuffix: 4, craftedCap: 2, sockets: 0 }), /Astrid's Creativity socketed; Serle's Triumph socketed; no free socket$/);
}

export function runPreSaleCases(cat: CraftCatalog): void {
  const doc = documentOf(cat, inputOf(cat, saleOf(cat, { pp1: 5, pp2: 2 }), [white, magicTop(1)]));
  runesAreAStep(doc);
  budgetHoldsEverything(doc);
  divinesHaveARule(doc);
  ruleCanBeFollowed(cat);
  wording(cat);
}
