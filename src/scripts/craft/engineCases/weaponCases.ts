import assert from "node:assert/strict";
import { buildWorld, type PlanInput, type StartOption } from "../../../core/craft/engine/plan";
import { makeState } from "../../../core/craft/engine/state";
import { planCraft } from "../../../core/craft/engine/verdict";
import { saleCurve, sideAdd, weaponValuer, type SideMod, type WeaponSaleInput } from "../../../core/craft/engine/weaponValue";
import type { EngineState } from "../../../core/craft/engine/types";
import type { CompiledTarget } from "../../../core/craft/engine/compile";
import { BOW_BASES, BOW_KEY_BANDS, BOW_RUNE, physicalBow } from "../../../core/craft/targets/physicalBow";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { LEAGUE, near, priced, priceSteps, syntheticWeights, testPrices } from "./fixtures";

/** A real bow with made-up weights and prices: what it sells for by physical DPS, and what is done with it. */

export const PRICES = testPrices({
  transmute: 0.01, aug: 0.01, annul: 0.5, "greater-essence-of-abrasion": 0.1, "greater-exalted-orb": 0.1, "omen-of-greater-exaltation": 0.3,
  "preserved-jawbone": 0.1, "omen-of-the-liege": 0.2, "omen-of-abyssal-echoes": 1,
  divine: 1, "greater-iron-rune": 0.04, artificers: 0.01,
});

const STEPS = priceSteps([[300, 0.5], [400, 2], [500, 10], [600, 40], [700, 120]]);

/** A side mod that is worth something at 500 and more at 600. */
export const LEVELS: SideMod = { id: "lv", label: "+2 to Level of all Attack Skills", modIds: new Set(["EssenceAttackSkillLevel1H1"]), adds: [{ at: 500, low: 2, value: 3, high: 6 }, { at: 600, low: 5, value: 8, high: 12 }] };

/** The measured step each key class is priced from. */
const STEP_OF: Readonly<Record<string, number>> = Object.fromEntries(BOW_KEY_BANDS.map((k) => [k.classId, k.step]));

export const saleOf = (cat: CraftCatalog, magic: Readonly<Record<string, number>>): Omit<WeaponSaleInput, "target"> => ({
  cat, base: BOW_BASES[0]!.stats, league: LEAGUE, steps: STEPS, saleShare: 0.8, rune: { physicalPct: 18, cost: 0.05, materials: BOW_RUNE.materials }, sideMods: [LEVELS],
  magic: Object.entries(magic).map(([k, v]) => ({ at: STEP_OF[k]!, quote: priced(v) })),
});

export const white: StartOption = { id: "white", label: "white bow", ilvl: 82, state: makeState({ rarity: "N" }), price: priced(0.05) };
export const magicTop = (price: number, owned = false): StartOption => ({ id: owned ? "own" : "magic", label: "magic bow, top % physical", ilvl: 82, state: makeState({ rarity: "M", prefix: ["pp1"], suffix: ["ns1"] }), price: priced(price), owned });

export const inputOf = (cat: CraftCatalog, sale: Omit<WeaponSaleInput, "target">, starts: readonly StartOption[]): PlanInput => {
  const spec = physicalBow();
  return { cat, spec, weights: syntheticWeights(cat, spec.itemClass, spec.base), goal: "sell", prices: PRICES, starts, valuer: (target: CompiledTarget) => weaponValuer({ ...sale, target }) };
};

/** The magic base with the best roll is worth more than what finishing it brings. */
function sellTheBase(cat: CraftCatalog): void {
  const verdictAt = (magic: number): string => {
    const own = magicTop(magic * 0.8, true);
    return planCraft(inputOf(cat, saleOf(cat, { pp1: magic }), [own]), { closeCalls: false, walks: 200 }).verdict.kind;
  };
  assert.equal(verdictAt(60), "sell-as-is", "a dear base is sold");
  assert.equal(verdictAt(1), "craft", "the same item, worth little as it is, is finished");
}

/** Better rolls and more physical mods are worth more; other mods add nothing. */
function valueFollowsDamage(cat: CraftCatalog): void {
  const input = inputOf(cat, saleOf(cat, { pp1: 5 }), [white]);
  const valueOf = weaponValuer({ ...saleOf(cat, { pp1: 5 }), target: buildWorld({ ...input, starts: [] }).ctx.target });
  const rare = (prefix: string[], suffix: string[] = []): ReturnType<typeof valueOf> => valueOf(makeState({ rarity: "R", prefix, suffix }));
  const plain = rare(["pp1", "fp"]);
  assert.ok(rare(["pp1", "fp", "hy"]).value! > plain.value! && plain.value! > rare(["pp3", "fp"]).value!, "more damage, more value");
  assert.ok(rare(["pp1", "fp"], ["as"]).pdps! > plain.pdps!, "attack speed counts");
  near(rare(["pp1", "fp"], ["ns1"]).value!, plain.value!, "a dead suffix adds nothing");
  near(valueOf(makeState({ rarity: "M", prefix: ["pp1"] })).value!, 4, "a magic base brings its share of the ask");
  assert.ok(rare(["pp1", "fp", "hy"], ["as"]).value! <= 120 * 0.8, "never above the highest measured price");
}

/** Review finding 3: a socket spent on Astrid's Creativity is a rune less, in damage and in cost. */
function socketsCount(cat: CraftCatalog): void {
  const sale = { ...saleOf(cat, {}), sideMods: [] };
  const target = buildWorld({ ...inputOf(cat, sale, []) }).ctx.target;
  const valueOf = weaponValuer({ ...sale, target });
  const item = (sockets: number): EngineState => makeState({ rarity: "R", prefix: ["pp2", "fp:c", "hy"], suffix: ["aa:d", "ns1", "ns1"], sockets });
  const [two, one, none] = [2, 1, 0].map((n) => valueOf(item(n)));
  assert.ok(two!.pdps! > one!.pdps! && one!.pdps! > none!.pdps!, "less physical damage with fewer runes");
  assert.ok(two!.value! > one!.value! && one!.value! > none!.value!, "and a lower price, also when asked one after the other");
  // flat 1 div per DPS shows the rune's own cost: only the runes still socketed are paid for
  const curve = saleCurve({ ...sale, target, steps: priceSteps([[300, 10], [700, 10]]) });
  near(curve(500, [], 0)! - curve(500, [], 2)!, 0.1, "two runes at 0.05");
}

/** The best side mod only, no more than measured, nothing below the first step. */
function sideModValue(cat: CraftCatalog): void {
  const pl: SideMod = { id: "pl", label: "projectile levels", modIds: new Set(["x"]), adds: [{ at: 550, low: 70, value: 75, high: 100 }] };
  const at = (dps: number, ...sides: string[]): number => sideAdd([LEVELS, pl], sides, dps);
  assert.deepEqual([at(499, "lv"), at(500, "lv"), at(599, "lv"), at(600, "lv"), at(900, "lv")], [0, 3, 3, 8, 8], "the step at or below the DPS");
  assert.equal(at(540, "pl"), 0, "a price for strong weapons is not read into weaker ones");
  assert.equal(at(600, "pl", "lv"), 75, "the best one, not the sum");
  assert.deepEqual([sideAdd([LEVELS], ["lv"], 600, "low"), sideAdd([LEVELS], ["lv"], 600, "high")], [5, 12], "both ends of the range");
  const sale = saleOf(cat, {});
  const valueOf = weaponValuer({ ...sale, target: buildWorld(inputOf(cat, sale, [])).ctx.target });
  const rare = (suffix: string[]): number => valueOf(makeState({ rarity: "R", prefix: ["pp1", "fp", "hy"], suffix })).value!;
  assert.ok(rare(["as", "lv:c"]) > rare(["as", "ns1:c"]), "attack levels bring something");
}

/** Review finding 11: rolls below the lowest step are worth an unknown amount, and the average says so. */
function unknownRolls(cat: CraftCatalog): void {
  const sale = { ...saleOf(cat, {}), sideMods: [], divine: 1_000 };
  const target = buildWorld(inputOf(cat, sale, [])).ctx.target;
  const item = makeState({ rarity: "R", prefix: ["pp1", "fp"] });
  const mean = Math.round(weaponValuer({ ...sale, target })(item).pdps!);
  const cut = weaponValuer({ ...sale, target, steps: priceSteps([[mean, 10], [700, 100]]) })(item);
  assert.ok(cut.unknownShare! > 0.1 && cut.unknownShare! < 0.9, `part of the rolls is unpriced: ${cut.unknownShare}`);
  assert.ok(cut.unknown.length > 0 && cut.value! < cut.atMost!, "and the value is a lower bound");
  near(cut.atMost! - cut.value!, cut.unknownShare! * 10 * sale.saleShare, "at most the lowest step each");
  const all = weaponValuer({ ...sale, target, steps: priceSteps([[100, 10], [700, 100]]) })(item);
  assert.ok(all.unknown.length === 0 && all.unknownShare == null, "fully priced");
}

/** Review finding 4: a junk fractured mod costs a slot, it does not end the craft. */
function junkFracture(cat: CraftCatalog): void {
  const state = makeState({ rarity: "R", prefix: ["pp1", "fp:c", "np1:l"], suffix: ["ns1"] });
  const own: StartOption = { id: "own", label: "own bow", ilvl: 82, state, price: priced(0.5), owned: true };
  const plan = planCraft(inputOf(cat, saleOf(cat, {}), [own]), { closeCalls: false, walks: 200 });
  assert.equal(plan.verdict.kind, "craft", "it is crafted on");
  assert.match(plan.best!.first.id, /^(bone|exalt)\./, "and the free suffixes are filled");
}

export function runWeaponCases(cat: CraftCatalog): void {
  valueFollowsDamage(cat);
  sideModValue(cat);
  socketsCount(cat);
  unknownRolls(cat);
  junkFracture(cat);
  sellTheBase(cat);
}
