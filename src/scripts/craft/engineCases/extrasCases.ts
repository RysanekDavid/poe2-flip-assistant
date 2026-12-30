import assert from "node:assert/strict";
import { compileTarget } from "../../../core/craft/engine/compile";
import { DEFAULT_SCOPE } from "../../../core/craft/engine/actions";
import { goalTarget, unknownExtras, type CraftGoalInput } from "../../../core/craft/engine/goal";
import { buildGoalWorlds } from "../../../core/craft/engine/goalPlan";
import { PER_HOUR } from "../../../core/craft/engine/handling";
import type { PlanInput, StartOption } from "../../../core/craft/engine/plan";
import { allSlots, makeState, slotInfo } from "../../../core/craft/engine/state";
import { defineTarget, type TargetSpec } from "../../../core/craft/engine/target";
import { planCraft, type CraftPlan } from "../../../core/craft/engine/verdict";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { NOT_SOLD, simulateRoute } from "../simulateWeapon";
import { near, priced, syntheticWeights, testPrices } from "./fixtures";
import { toyPlan, white } from "./handCases";

/** Mods a goal does not need but the player gives something for. */

/** Either tier of the wanted mod will do: 100 of 1,000 the top one, worth `worth` more, and 300 the low one. */
const twoTiers = (worth: number): TargetSpec => defineTarget({
  id: "toy", label: "Toy", itemClass: "Bows", base: "Toy Bow", ilvl: 82, whittleSplit: 1,
  classes: [
    { id: "k", label: "top tier", role: "key", side: "prefix", families: ["ToyKey"], minLevel: 75, worth },
    { id: "l", label: "low tier", role: "key", side: "prefix", families: ["ToyKey"], maxLevel: 74 },
  ],
  results: [{ id: "hit", label: "wanted mod", grade: 1, rarity: "M", full: true, needs: [{ anyOf: ["k", "l"] }] }],
  evidence: ["made up"],
});

/** A try costs 2 and hits either tier 4 times in 10. */
function byHand(): void {
  const at = (worth: number): CraftPlan => toyPlan({ spec: twoTiers(worth), prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: {}, goal: "own-use" });
  const figures: ReadonlyArray<readonly [worth: number, net: number, money: number, extras: number]> = [
    [0, -5, 5, 0],
    // a quarter of the finished items has the top tier
    [12, -2, 5, 3],
    // from 20 on, holding out for it (20 div) beats stopping at the first hit
    [19, -0.25, 5, 4.75],
    [40, 20, 20, 40],
  ];
  for (const [worth, net, money, extras] of figures) {
    const best = at(worth).best!;
    near(best.net!, net, `net at ${worth}`, 1e-3);
    near(best.spent!.money, money, `money at ${worth}: what is paid, not what it is worth`, 1e-3);
    near(best.spent!.extras, extras, `extras at ${worth}`, 1e-3);
  }
}

const BOW = { itemClass: "Bows", base: "Warmonger Bow", ilvl: 82 } as const;
const PHYSICAL = "#% increased Physical Damage";
const SPEED = "#% increased Attack Speed";
const CRIT = "#% increased Critical Hit Chance";
const WANTED: CraftGoalInput["wanted"] = [{ side: "prefix", anyOf: [{ mod: PHYSICAL, minTier: 3 }] }, { side: "suffix", anyOf: [{ mod: SPEED, minTier: 3 }] }];
const goalOf = (extras: CraftGoalInput["extras"]): CraftGoalInput => ({ label: "made up", ...BOW, wanted: WANTED, extras });

/** A better tier still fulfils the wish; a mod nobody can put a worth on is named, not counted as nothing. */
function inTheGoal(cat: CraftCatalog): void {
  const plain = goalTarget(cat, goalOf([])).spec;
  const { spec } = goalTarget(cat, goalOf([{ side: "prefix", anyOf: [{ mod: PHYSICAL, minTier: 1 }], worth: 4 }, { side: "suffix", anyOf: [{ mod: CRIT, minTier: 2 }], worth: 2, from: "a search" }]));
  const better = spec.classes.filter((c) => c.worth === 4);
  assert.ok(better.length > 0 && better.every((c) => spec.results.every((r) => r.needs.some((n) => n.anyOf.includes(c.id)))), "the better tier is the wish, too");
  const beside = spec.classes.filter((c) => c.worth === 2);
  assert.ok(beside.length === 1 && beside[0]!.role === "accepted" && !spec.results.some((r) => r.needs.some((n) => n.anyOf.includes(beside[0]!.id))), "the other mod is never needed");
  const modsOf = (s: TargetSpec): string[] => s.classes.filter((c) => c.worth !== 2).flatMap((c) => c.modIds!).sort();
  assert.deepEqual(modsOf(spec), modsOf(plain), "the wishes ask for the same mods as before");
  const unknown = goalOf([{ side: "suffix", anyOf: [{ mod: CRIT }], worth: null }]);
  assert.deepEqual(goalTarget(cat, unknown).spec.classes, plain.classes, "an unknown worth changes no choice");
  assert.deepEqual(unknownExtras(unknown), ["Critical Hit Chance"]);
  assert.ok(goalTarget(cat, unknown).spec.evidence.some((x) => /worth unknown/.test(x)));
}

const MATERIALS = { transmute: 0.001, aug: 0.001, annul: 0.3, regal: 0.01, exalt: 0.01, "greater-exalted-orb": 0.05, "greater-essence-of-haste": 0.05, "greater-essence-of-abrasion": 0.05 };
const WHITE: StartOption = { id: "white", label: "white", ilvl: 82, state: makeState({ rarity: "N" }), price: priced(0.1) };

/** Played on real items: the money is spent, and the finished items carry the extras the plan says. */
function played(cat: CraftCatalog): string {
  const weights = syntheticWeights(cat, BOW.itemClass, BOW.base);
  const shared = { cat, weights, prices: testPrices(MATERIALS), scope: DEFAULT_SCOPE, stateCap: 100_000 };
  const bestOf = (goal: CraftGoalInput) => {
    const made = buildGoalWorlds(cat, goal, shared, () => [WHITE]);
    const input: PlanInput = { ...shared, starts: [WHITE], spec: made.spec, goal: "own-use", rate: 5 / PER_HOUR, valuer: () => () => ({ value: null, unknown: ["a bow"] }) };
    return planCraft(input, { closeCalls: false, walks: 200 }, made.worlds).best!;
  };
  const best = bestOf(goalOf([{ side: "prefix", anyOf: [{ mod: PHYSICAL, minTier: 1 }], worth: 20 }, { side: "suffix", anyOf: [{ mod: CRIT, minTier: 2 }], worth: 8 }]));
  const r = simulateRoute({ cat, route: best, prices: shared.prices, sell: NOT_SOLD, runs: 5_000, seed: 5 });
  near(r.meanSpend, best.spent!.money, "money", 0.02 * best.spent!.money + 3 * r.spendError);
  const plain = bestOf(goalOf([]));
  assert.ok(best.spent!.money > 1.5 * plain.spent!.money, "extras this dear are crafted for");
  assert.ok(best.net! > plain.net!, "and that leaves the player better off");
  return `${best.spent!.money.toFixed(2)} for extras worth ${best.spent!.extras.toFixed(2)}`;
}

/** A class with a worth is found on an item by its own token. */
function tokens(cat: CraftCatalog): void {
  const { spec } = goalTarget(cat, goalOf([{ side: "suffix", anyOf: [{ mod: CRIT, minTier: 2 }], worth: 2 }]));
  const target = compileTarget({ cat, spec, weights: syntheticWeights(cat, BOW.itemClass, BOW.base) });
  const id = spec.classes.find((c) => c.worth)!.id;
  const [slot] = allSlots(makeState({ rarity: "R", suffix: [id] })).map(slotInfo);
  assert.ok(slot!.kind === "mod" && target.classes.get(slot!.classId)!.spec?.worth === 2);
}

export function runExtrasCases(cat: CraftCatalog): string {
  byHand();
  inTheGoal(cat);
  tokens(cat);
  return played(cat);
}
