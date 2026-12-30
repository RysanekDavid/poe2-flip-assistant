import assert from "node:assert/strict";
import { settle } from "../../../core/craft/engine/components";
import { DEFAULT_SCOPE } from "../../../core/craft/engine/actions";
import { compileTarget } from "../../../core/craft/engine/compile";
import { replayItem } from "../../../core/craft/engine/corpus/replay";
import { buildPlanDocument } from "../../../core/craft/engine/documentBuild";
import { GOAL_DETAIL, goalTarget, type CraftGoalInput } from "../../../core/craft/engine/goal";
import { buildGoalWorlds } from "../../../core/craft/engine/goalPlan";
import { PER_HOUR } from "../../../core/craft/engine/handling";
import type { PlanInput, StartOption } from "../../../core/craft/engine/plan";
import { makeState } from "../../../core/craft/engine/state";
import { planCraft, type CraftPlan } from "../../../core/craft/engine/verdict";
import { physicalBow } from "../../../core/craft/targets/physicalBow";
import { withTopTiers } from "../../../core/craft/targets/physicalPrefixes";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { playChoice } from "../playChoice";
import { NOT_SOLD, simulateRoute } from "../simulateWeapon";
import { checkDocument } from "./documentCases";
import { LEAGUE, near, priced, syntheticWeights, testPrices } from "./fixtures";

/** Crafting towards a goal the player names: no sale price anywhere. */

const BOW = { itemClass: "Bows", base: "Warmonger Bow", ilvl: 82 } as const;
type Wanted = CraftGoalInput["wanted"][number];
const PHYSICAL: Wanted = { side: "prefix", anyOf: [{ mod: "#% increased Physical Damage", minTier: 2 }] };
const SPEED: Wanted = { side: "suffix", anyOf: [{ mod: "#% increased Attack Speed", minTier: 3 }] };
const LEVELS: Wanted = { side: "suffix", anyOf: [{ mod: "+2 to Level of all Projectile Skills" }] };

const goalOf = (wanted: CraftGoalInput["wanted"], enough?: number): CraftGoalInput => ({ label: "made up", ...BOW, wanted, ...(enough ? { enough } : {}) });

/** Wishes in words become exact modifiers, by tier, value, or several at once. */
function wishes(cat: CraftCatalog): void {
  const modsOf = (w: Wanted): string[] => {
    const { spec } = goalTarget(cat, goalOf([w]));
    return spec.classes.flatMap((c) => c.modIds!.map((id) => cat.mods[id]!.text));
  };
  const lows = (texts: readonly string[]): number[] => texts.map((t) => Number(/\d+/.exec(t)![0])).sort((a, b) => b - a);
  assert.deepEqual(lows(modsOf(PHYSICAL)), [170, 155], "tier 2 or better");
  assert.deepEqual(lows(modsOf({ side: "prefix", anyOf: [{ mod: "#% increased Physical Damage", minValue: 135 }] })), [170, 155, 135], "at least a value");
  const either = modsOf({ side: "suffix", anyOf: [{ mod: "#% increased Attack Speed", minTier: 1 }, { mod: "#% increased Critical Hit Chance", minTier: 1 }] });
  assert.ok(either.some((t) => /Attack Speed/.test(t)) && either.some((t) => /Critical Hit Chance/.test(t)), "either of two mods");
  assert.throws(() => modsOf({ side: "suffix", anyOf: [{ mod: "#% increased Block chance" }] }), /no suffix reads/);
  assert.throws(() => goalTarget(cat, { ...goalOf([{ side: "prefix", anyOf: [{ mod: "#% increased Physical Damage", minTier: 1 }] }]), ilvl: 60 }), /needs item level/);
  assert.throws(() => goalTarget(cat, goalOf([PHYSICAL, PHYSICAL])), /asks for nothing/);
}

/** "Two of these three" lists every pair; the required one is in each. */
function enough(cat: CraftCatalog): void {
  const split = withTopTiers(physicalBow());
  assert.deepEqual(split.results.find((r) => r.id === "full")!.needs.map((n) => n.anyOf.length), [4, 2, 2, 2], "either tier of flat and hybrid will do");
  assert.equal(new Set(split.classes.map((c) => c.id)).size, physicalBow().classes.length + 2);
  const { spec } = goalTarget(cat, goalOf([{ ...PHYSICAL, required: true }, SPEED, LEVELS], 2));
  assert.deepEqual(spec.results.map((r) => r.needs.map((n) => n.anyOf.join())), [["w1", "w2k1,w2k2"], ["w1", "w3"]], "rolled and desecrated attack speed are two kinds of one wish");
  const together = goalTarget(cat, goalOf([PHYSICAL, SPEED]), "wishes");
  assert.deepEqual([together.spec.classes.map((c) => c.id), together.leftOut.length], [["w1", "w2"], 1], "a larger goal counts them as one and says so");
  const merged = goalTarget(cat, goalOf([{ ...PHYSICAL, required: true }, SPEED, LEVELS], 2), "merged");
  assert.equal(merged.spec.classes.length, 2, "interchangeable wishes count as one");
  assert.ok(merged.leftOut.length > 0, "and the plan says so");
}

const MATERIALS = { transmute: 0.001, "greater-orb-of-transmutation": 0.002, aug: 0.001, annul: 0.3, regal: 0.01, exalt: 0.01, "greater-exalted-orb": 0.05, "omen-of-sinistral-exaltation": 0.4, "omen-of-dextral-exaltation": 0.4, "greater-essence-of-haste": 0.05, "greater-essence-of-abrasion": 0.05, "preserved-jawbone": 0.1 };
const WHITE: StartOption = { id: "white", label: "white", ilvl: 82, state: makeState({ rarity: "N" }), price: priced(0.1) };

interface Planned {
  input: PlanInput;
  plan: CraftPlan;
}

function plan(cat: CraftCatalog, goal: CraftGoalInput, more: Partial<PlanInput> = {}, materials: Readonly<Record<string, number>> = MATERIALS): Planned {
  const weights = syntheticWeights(cat, BOW.itemClass, BOW.base);
  const shared = { cat, weights, prices: testPrices(materials), scope: DEFAULT_SCOPE, stateCap: 100_000 };
  const made = buildGoalWorlds(cat, goal, shared, () => more.starts ?? [WHITE]);
  const input: PlanInput = { ...shared, starts: [WHITE], ...more, spec: made.spec, goal: "own-use", rate: 5 / PER_HOUR, valuer: () => () => ({ value: null, unknown: ["a bow"] }) };
  return { input, plan: planCraft(input, { closeCalls: false, walks: 500 }, made.worlds) };
}

/** Nobody knows a sale price, and the plan still stands; played on real items it costs what it says. */
function cheapestWay(cat: CraftCatalog): string {
  const { input, plan: p } = plan(cat, goalOf([PHYSICAL, SPEED]));
  assert.equal(p.verdict.kind, "craft", "a goal needs no sale price");
  const best = p.best!;
  const r = simulateRoute({ cat, route: best, prices: input.prices, sell: NOT_SOLD, runs: 20_000, seed: 3 });
  assert.equal(r.fullHit, 1, "every run ends with the item");
  near(r.meanSpend, best.spent!.money, "money", 0.02 * best.spent!.money + 3 * r.spendError);
  // round 4, finding 7: each figure has its own error; without sales, that of the spend is the whole of it
  assert.ok(r.saleError === 0 && Math.abs(r.spendError - r.error) < 1e-9);
  near(r.seconds / best.spent!.seconds, 1, "handling", 0.06);
  const doc = buildPlanDocument({ id: "goal", title: "Goal", league: LEAGUE, now: 0, cat, weights: input.weights, bases: [{ base: BOW.base, input, plan: p }], saleShares: [], sales: [], otherMaterials: [], assumptions: ["made up"], leftOut: [], notes: [] });
  checkDocument(doc);
  return `${r.meanSpend.toFixed(2)} against ${best.spent!.money.toFixed(2)}`;
}

/** An item in hand is finished rather than bought anew, and a dearer first move really costs more. */
function ownedAndForced(cat: CraftCatalog): void {
  const goal = goalOf([PHYSICAL, SPEED]);
  const target = compileTarget({ cat, spec: goalTarget(cat, goal).spec, weights: syntheticWeights(cat, BOW.itemClass, BOW.base) });
  const mod = { text: "175% increased Physical Damage", side: "prefix", tier: 1 } as const;
  const read = replayItem(cat, target, { rarity: "magic", mods: [{ ...mod, kind: "explicit", wanted: true }], openPrefix: 0, openSuffix: 1 });
  assert.ok("state" in read && read.state.prefix.tokens.join() === "w1", "the item is read in the goal's words");
  const { input, plan: p } = plan(cat, goal, { starts: [{ id: "own", label: "own", ilvl: 82, state: read.state, price: priced(0), owned: true }, WHITE] });
  const [own, bought] = [p.routes.find((r) => r.start.owned)!, p.routes.find((r) => !r.start.owned)!];
  assert.ok(own.net! > bought.net!, "half the work is done");
  const { graph } = own.world;
  const free = graph.edges[own.state]!.map((e) => e.action.id);
  assert.ok(free.length > 1 && free.includes(own.first.id));
  const play = { world: own.world, solution: own.solution, state: read.state, engineId: own.first.id, expertId: "", wasted: 0, next: bought, prices: input.prices };
  const engine = playChoice(cat, play, own.first.id, input.rate!, 20_000, 1);
  near(engine.cost, -own.net!, "the engine's choice", 0.02 * engine.cost + 3 * engine.error);
  const other = free.find((id) => id !== own.first.id)!;
  const forced = playChoice(cat, play, other, input.rate!, 20_000, 2);
  assert.ok(forced.cost > engine.cost - 3 * (forced.error + engine.error), `${other} can't beat the plan`);
}

/** Three suffixes fit on an item; a fourth needs Serle's Triumph, and without its price nothing leads there. */
function fourSuffixes(cat: CraftCatalog): void {
  const suffix = (mod: string, minTier: number): Wanted => ({ side: "suffix", anyOf: [{ mod, minTier }] });
  const goal = goalOf([suffix("#% increased Attack Speed", 6), suffix("#% increased Critical Hit Chance", 5), suffix("+#% to Critical Damage Bonus", 5), suffix("+# to Dexterity", 7)]);
  const known = { ...MATERIALS, artificers: 0.01 };
  const { plan: without } = plan(cat, goal, {}, known);
  assert.ok(without.verdict.kind === "unknown" && without.verdict.missing.includes("price of: serles-triumph"), "the missing price is named");
  assert.ok(without.best === null && without.facts.length === 0, "and nothing is said about a plan that never ends");
  const { input, plan: p } = plan(cat, goal, {}, { ...known, "serles-triumph": 1 });
  const best = p.best!;
  assert.equal(p.verdict.kind, "craft");
  const r = simulateRoute({ cat, route: best, prices: input.prices, sell: NOT_SOLD, runs: 4_000, seed: 9 });
  near(r.meanSpend, best.spent!.money, "money for four suffixes", 0.02 * best.spent!.money + 3 * r.spendError);
}

/** A loop that moves in turns: leaping ahead on two sweeps alone once sent it to infinity. */
function loopsSettle(): void {
  for (const order of [[0, 1, 2, 3], [0, 2, 1, 3], [3, 1, 0, 2], [3, 0, 1, 2]]) {
    const v = new Float64Array(4);
    const next = (s: number): number => (s === 0 || s === 2 ? 20 + v[1]! : s === 1 ? 7 + v[3]! : 2 + 0.02 * v[2]! + 0.8 * v[0]!);
    settle({ order: Int32Array.from(order), ends: [4] }, v, next, 1e-9);
    // d = 2 + 0.82 * (27 + d)
    near(v[3]!, 24.14 / 0.18, `order ${order.join()}`, 1e-6);
  }
}

export function runGoalCases(cat: CraftCatalog): string {
  assert.equal(GOAL_DETAIL[0], "full");
  loopsSettle();
  wishes(cat);
  enough(cat);
  ownedAndForced(cat);
  fourSuffixes(cat);
  return cheapestWay(cat);
}
