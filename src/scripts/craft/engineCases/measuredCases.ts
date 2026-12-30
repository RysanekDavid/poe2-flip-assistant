import assert from "node:assert/strict";
import { DEFAULT_SCOPE } from "../../../core/craft/engine/actions";
import { compileTarget } from "../../../core/craft/engine/compile";
import { goalTarget, unknownExtras, type CraftGoalInput } from "../../../core/craft/engine/goal";
import { buildGoalWorlds } from "../../../core/craft/engine/goalPlan";
import { PER_HOUR } from "../../../core/craft/engine/handling";
import { reachesPrice, withMeasuredExtras, worthOver, type PricedBy } from "../../../core/craft/engine/measuredExtras";
import { perfectText, perfectUses } from "../../../core/craft/engine/orbGrades";
import { buildWorld, buildWorlds, type ItemWorth, type PlanInput, type StartOption } from "../../../core/craft/engine/plan";
import type { ItemValue } from "../../../core/craft/engine/prices";
import { div } from "../../../core/craft/engine/report";
import { unpricedMods } from "../../../core/craft/engine/remarks";
import { allSlots, makeState, slotInfo } from "../../../core/craft/engine/state";
import { defineTarget } from "../../../core/craft/engine/target";
import type { EngineState } from "../../../core/craft/engine/types";
import { planCraft, type CraftPlan } from "../../../core/craft/engine/verdict";
import { addsDamage } from "../../../core/craft/engine/weaponRolls";
import { weaponValuer } from "../../../core/craft/engine/weaponValue";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { NOT_SOLD, simulateRoute } from "../simulateWeapon";
import { askedWorth, type WeaponMarket } from "../weaponMarket";
import { LEAGUE, near, priced, syntheticWeights, testPrices, unpriced } from "./fixtures";
import { toyInput, white } from "./handCases";
import { inputOf, LEVELS, saleOf } from "./weaponCases";

/** Better versions of a finished item are worth what asks say more for them, and mods nobody priced are named. */

const has = (s: EngineState, classId: string): boolean => allSlots(s).some((t) => {
  const i = slotInfo(t);
  return i.kind === "mod" && i.classId === classId;
});

/** 100 of 1,000 hit the top tier and 300 the low one; a try costs 2. */
const TIERS = defineTarget({
  id: "toy", label: "Toy", itemClass: "Bows", base: "Toy Bow", ilvl: 82, whittleSplit: 1,
  classes: [
    { id: "k", label: "top tier", role: "key", side: "prefix", families: ["ToyKey"], minLevel: 75 },
    { id: "l", label: "low tier", role: "key", side: "prefix", families: ["ToyKey"], maxLevel: 74 },
  ],
  results: [{ id: "hit", label: "wanted mod", grade: 1, rarity: "M", full: true, needs: [{ anyOf: ["k", "l"] }] }],
  evidence: ["made up"],
});

/** Asks of 60 and 20 leave the top tier 40 ahead: the same plan as for a typed worth of 40. */
function byHand(): void {
  const base = toyInput({ spec: TIERS, prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: {}, goal: "own-use" });
  const worlds = buildWorlds(base);
  const bestAt = (top: ItemValue, low: ItemValue): NonNullable<CraftPlan["best"]> => {
    const of: ItemWorth["of"] = () => (s) => (has(s, "k") ? top : low);
    return planCraft({ ...base, worth: { of, over: worthOver(TIERS, worlds, of)! } }, { closeCalls: false, walks: 200 }, worlds).best!;
  };
  const ask = (value: number): ItemValue => ({ value, unknown: [] });
  const cases: ReadonlyArray<readonly [top: ItemValue, low: ItemValue, money: number, extras: number, why: string]> = [
    [ask(60), ask(20), 20, 40, "holds out for the better one"],
    [ask(32), ask(20), 5, 3, "takes either"],
    // the low one is worth 0 to 50 for all anybody knows: only 10 are sure
    [ask(60), { value: 0, unknown: ["some rolls"], unknownShare: 0.5, atMost: 50 }, 5, 2.5, "the plainest counts at the most it can be worth"],
  ];
  for (const [top, low, money, extras, why] of cases) {
    const best = bestAt(top, low);
    near(best.spent!.money, money, `money: ${why}`, 1e-3);
    near(best.spent!.extras, extras, `extras: ${why}`, 1e-3);
  }
  const nobody: ItemValue = { value: null, unknown: ["never priced"] };
  // counted as 0, the unknown top tier would be thrown away for the low one
  assert.equal(worthOver(TIERS, worlds, () => (s) => (has(s, "k") ? nobody : ask(20))), null, "a finished item nobody can price leaves no worth to compare");
}

const BOW = { itemClass: "Bows", base: "Warmonger Bow", ilvl: 82 } as const;
const PHYSICAL = "#% increased Physical Damage";
const CRIT = "#% increased Critical Hit Chance";
const goalWith = (extras?: CraftGoalInput["extras"]): CraftGoalInput => ({
  label: "made up", ...BOW, ...(extras ? { extras } : {}),
  wanted: [{ side: "prefix", anyOf: [{ mod: PHYSICAL, minTier: 3 }] }, { side: "suffix", anyOf: [{ mod: "#% increased Attack Speed", minTier: 3 }] }],
});
const byDamage = (cat: CraftCatalog): PricedBy => (id) => (addsDamage(cat.mods[id]!) ? "damage" : null);

/** Which mods the goal then tells apart, and when it leaves the player's own words alone. */
function finerGoal(cat: CraftCatalog): void {
  const by = byDamage(cat);
  const modsOf = (g: CraftGoalInput): string[] => goalTarget(cat, g).spec.classes.filter((c) => c.role === "key").flatMap((c) => c.modIds!).sort();
  for (const apart of [true, false]) {
    const g = withMeasuredExtras(cat, goalWith(), by, apart)!;
    const { spec } = goalTarget(cat, g);
    const beside = spec.classes.filter((c) => c.role === "accepted").flatMap((c) => c.modIds!);
    assert.ok(beside.some((id) => cat.mods[id]!.text.startsWith("Adds")), "flat damage is welcome without being asked for");
    assert.ok(beside.every((id) => by(id) === "damage"), "and nothing nobody priced");
    assert.equal(new Set(beside).size, beside.length, "every mod counts once");
    assert.deepEqual(modsOf(g), modsOf(goalWith()), "the wishes ask for the same mods as before");
    assert.ok(spec.classes.every((c) => c.worth == null), "no made-up worth of a single mod");
    assert.deepEqual(unknownExtras(g), []);
    assert.equal(spec.evidence.some((x) => /^welcome, not needed: Physical Damage.*, best tier, worth what measured/.test(x)), apart, "a better tier says of which mod");
  }
  const kinds = (apart: boolean): number => goalTarget(cat, withMeasuredExtras(cat, goalWith(), by, apart)!).spec.classes.length;
  assert.ok(kinds(true) > kinds(false), "best tiers on their own");
  const typed = (mod: string, worth: number | null): CraftGoalInput["extras"] => [{ side: mod === CRIT ? "suffix" : "prefix", anyOf: [{ mod, minTier: 1 }], worth }];
  assert.equal(withMeasuredExtras(cat, goalWith(typed(PHYSICAL, 4)), by, true), null, "a worth the player typed is what counts");
  assert.deepEqual(unknownExtras(withMeasuredExtras(cat, goalWith(typed(CRIT, null)), by, true)!), ["Critical Hit Chance (tier 1 or better)"], "a mod no ask covers stays unknown");
}

const MATERIALS = { transmute: 0.001, aug: 0.001, annul: 0.3, regal: 0.01, "greater-exalted-orb": 0.05, "greater-essence-of-haste": 0.05, "greater-essence-of-abrasion": 0.05 };
const PERFECT = "perfect-exalted-orb";
const WHITE: StartOption = { id: "white", label: "white", ilvl: 82, state: makeState({ rarity: "N", sockets: 2 }), price: priced(0.1) };
/** Dear enough that leaving it out of either side would show. */
const RUNE = { materials: [{ id: "rune", label: "Rune", qty: 1 }], cost: 0.5 };

/** Every welcome mod on the item adds `each` to what it is asked at. */
function realPlans(cat: CraftCatalog, each: number): (perfect: number) => { plan: CraftPlan; prices: PlanInput["prices"] } {
  const weights = syntheticWeights(cat, BOW.itemClass, BOW.base);
  const goal = withMeasuredExtras(cat, goalWith(), byDamage(cat), false)!;
  const of: ItemWorth["of"] = (t) => (s) => ({ value: 5 + each * allSlots(s).map(slotInfo).filter((i) => i.kind === "mod" && t.classes.get(i.classId)!.role === "accepted").length, unknown: [] });
  assert.ok(reachesPrice(compileTarget({ cat, spec: goalTarget(cat, goal).spec, weights }), of(compileTarget({ cat, spec: goalTarget(cat, goal).spec, weights }))));
  return (perfect) => {
    const prices = testPrices({ ...MATERIALS, [PERFECT]: perfect });
    const shared = { cat, weights, prices, scope: DEFAULT_SCOPE, stateCap: 100_000, runes: RUNE };
    const made = buildGoalWorlds(cat, goalWith(), shared, () => [WHITE], [goal]);
    assert.equal(made.goal, goal, "the finer goal is the one planned");
    const input: PlanInput = { ...shared, starts: [WHITE], spec: made.spec, goal: "own-use", rate: 5 / PER_HOUR, valuer: () => () => ({ value: null, unknown: ["a bow"] }), worth: { of, over: worthOver(made.spec, made.worlds, of)! } };
    return { plan: planCraft(input, { closeCalls: false, walks: 2_000 }, made.worlds), prices };
  };
}

/** The price a Perfect Exalted Orb is said to pay below is right: a little under it the plan uses one, a little over it not. */
function perfectOrbs(cat: CraftCatalog, planAt: ReturnType<typeof realPlans>): number {
  const dear = planAt(50);
  const said = perfectText(dear.plan, dear.prices).map((r) => r.plain).join(" ");
  assert.match(said, /never uses a Perfect Exalted Orb: at 50\.0 div it is too dear/);
  const uses = perfectUses(dear.plan, "exalt");
  // named is the nearest item that is no rarity; the nearest of all is what the plan turns at
  assert.ok(said.includes(`below about ${div(50 - uses.find((u) => u.share >= 0.005)!.short)}`), said);
  const upTo = 50 - uses[0]!.short;
  assert.ok(upTo > 0 && upTo < 50, `turns at ${upTo}`);
  const gainAt = (price: number): number => Math.max(...perfectUses(planAt(price).plan, "exalt").map((u) => u.gain));
  assert.ok(gainAt(upTo * 0.97) > 0 && gainAt(upTo * 1.03) < 0, `the orb turns at ${upTo}`);
  const cheap = planAt(upTo / 2);
  assert.match(perfectText(cheap.plan, cheap.prices).map((r) => r.plain).join(" "), /A Perfect Exalted Orb \(.*\) pays in this plan/);
  return upTo;
}

/** What sellers ask for the item as it is: no sale share, no Divine Orb first, and no price of a mod every finished item has. */
function asksFor(cat: CraftCatalog): void {
  const { base, steps, sideMods, rune } = saleOf(cat, {});
  const market: WeaponMarket = { itemClass: "Bows", name: "a bow", base, steps, sideMods, magic: [], whites: [], finished: [] };
  const terms = { cat, league: LEAGUE, saleShare: 0.8, rune, divine: 0.01 };
  const levels: CraftGoalInput = { ...goalWith(), wanted: [...goalWith().wanted, { side: "suffix", anyOf: [{ modId: [...LEVELS.modIds][0]! }] }] };
  const [flat] = [...Object.keys(cat.mods)].filter((id) => cat.mods[id]!.text.startsWith("Adds") && addsDamage(cat.mods[id]!));
  const [level] = LEVELS.modIds;
  const [free, sided] = [askedWorth(cat, market, terms, goalWith())!, askedWorth(cat, market, terms, levels)!];
  assert.deepEqual([free.by(flat!), free.by(level!), sided.by(flat!), sided.by(level!)], ["damage", "side", "damage", null]);
  assert.deepEqual([free.without.length, sided.without.length], [0, 1], "the plan can say what the asks were read without");
  const target = buildWorld(inputOf(cat, saleOf(cat, {}), [])).ctx.target;
  const rare = makeState({ rarity: "R", prefix: ["pp1", "fp", "hy"], suffix: ["as", "lv:c"] });
  const asIs = weaponValuer({ ...saleOf(cat, {}), target, saleShare: 1, divine: 1e6 })(rare).value!;
  near(free.of(target)(rare).value!, asIs, "the full ask with the rolls it has");
  assert.ok(sided.of(target)(rare).value! < asIs, "what the wished mod itself is worth does not count as better");
  assert.equal(askedWorth(cat, { ...market, steps: steps.map((s) => ({ ...s, quote: unpriced("a bow") })) }, terms, goalWith()), null, "nobody measured any");
}

function played(cat: CraftCatalog, { plan, prices }: { plan: CraftPlan; prices: PlanInput["prices"] }): string {
  const best = plan.best!;
  const r = simulateRoute({ cat, route: best, prices, sell: NOT_SOLD, keep: (item) => RUNE.cost * item.sockets, runs: 5_000, seed: 5 });
  near(r.meanSpend, best.spent!.money, "money", 0.02 * best.spent!.money + 3 * r.spendError);
  return `${best.spent!.money.toFixed(2)}/${r.meanSpend.toFixed(2)}`;
}

/** A useful mod nobody priced is said by name; a priced, a wanted and a too weak one are not. */
function namedMods(cat: CraftCatalog): void {
  const target = compileTarget({ cat, spec: goalTarget(cat, goalWith()).spec, weights: syntheticWeights(cat, BOW.itemClass, BOW.base) });
  const listed = (isPriced: (id: string) => boolean): string => unpricedMods(cat, [target], isPriced).map((r) => r.plain).join(" ");
  const by = byDamage(cat);
  const text = listed((id) => by(id) != null);
  assert.ok(text.includes("Critical Hit Chance") && /Dexterity/.test(text), "named although they count for nothing");
  assert.ok(!/Attack Speed/.test(text) && !/flat Physical Damage/.test(text), "wanted and priced mods are not");
  assert.match(listed(() => false), /flat Physical Damage/);
  assert.equal(listed(() => true), "");
  assert.match(unpricedMods(cat, [target], () => false, " on this one")[0]!.plain!, /worth on this one\./);
}

export function runMeasuredCases(cat: CraftCatalog): string {
  byHand();
  finerGoal(cat);
  namedMods(cat);
  asksFor(cat);
  const planAt = realPlans(cat, 3);
  const upTo = perfectOrbs(cat, planAt);
  return `${played(cat, planAt(upTo / 2))}, a Perfect Exalted Orb up to ${upTo.toFixed(2)}`;
}
