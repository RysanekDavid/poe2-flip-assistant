import assert from "node:assert/strict";
import { compileTarget } from "../../../core/craft/engine/compile";
import { buildWorld, type PlanInput, type Route, type StartOption } from "../../../core/craft/engine/plan";
import { resultValuer, type MaterialPrices, type Valuer } from "../../../core/craft/engine/prices";
import { expectedTotal, planChain } from "../../../core/craft/engine/chain";
import { checkItem, materialsOf } from "../../../core/craft/engine/simulator/ledger";
import { newItem, type HiddenMod, type Item, type PoolFamily, type RealMod } from "../../../core/craft/engine/simulator/item";
import { perform, type MoveWorld } from "../../../core/craft/engine/simulator/moves";
import { realWorld } from "../../../core/craft/engine/simulator/fromPlan";
import { tokenWith, viewOf, type SimulatorResult } from "../../../core/craft/engine/simulator/run";
import { PESSIMISTIC_RULES, rulesOf } from "../../../core/craft/engine/ruleOptions";
import { makeState } from "../../../core/craft/engine/state";
import type { TargetSpec } from "../../../core/craft/engine/target";
import { planCraft, type CraftPlan } from "../../../core/craft/engine/verdict";
import { physicalBow } from "../../../core/craft/targets/physicalBow";
import { seededRandom } from "../../../core/craft/engine/walks";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { simulateRoute, simulateWeapon } from "../simulateWeapon";
import { near, priced, syntheticWeights, testPrices, unpriced } from "./fixtures";
import { inputOf, magicTop, PRICES, saleOf, white } from "./weaponCases";

/** The solver's plans played on real items, with costs and legality worked out by the simulator itself. */

/**
 * Odds, costs and sale values are compared one by one, each within 1% of the money it is about, plus
 * three standard errors, which are held down too: a run that can't tell is no agreement. Profit is a small difference of large
 * sums: a check on it alone lets a wrong value of one part hide in the noise of the others.
 */
const TOLERANCE = 0.01;
const NOISE = 3;
const MOST_NOISE = 0.006;
/** Which items are sold varies most: from nothing to the dearest bow. */
const MOST_NOISE_SOLD = 0.01;

class Sum {
  private n = 0;
  private sum = 0;
  private squares = 0;
  add(x: number): void {
    this.n++;
    this.sum += x;
    this.squares += x * x;
  }
  get mean(): number {
    return this.sum / this.n;
  }
  get error(): number {
    return Math.sqrt(Math.max(0, this.squares / this.n - this.mean ** 2) / this.n);
  }
}

function within(what: string, got: { mean: number; error: number }, planned: number, scale: number, most = MOST_NOISE): void {
  assert.ok(got.error <= most * scale, `${what}: enough runs to tell, ${got.error} on ${scale}`);
  near(got.mean, planned, what, TOLERANCE * scale + NOISE * got.error);
}

/**
 * How much cheaper than planned an attempt with Omen of Whittling may turn out. The plan takes every
 * unwanted mod for one from a Perfect orb (actions/whittle.ts), here nearly all come from Greater ones.
 */
const WHITTLING_CARE = 0.06;

/** Share of plays, around the eight in ten that are promised. */
const BUDGET_NOISE = 0.015;

type Play = (onSold: (item: Item, money: number) => void) => SimulatorResult;

/** `saleOfState`: what the plan thinks an item brings. */
function agree({ facts }: Pick<CraftPlan, "facts">, route: Route, saleOfState: Valuer, play: Play, whittles = false): string {
  const tokenOf = tokenWith(route.world.ctx.target.classOf);
  const [planned, gap] = [new Sum(), new Sum()];
  const r = play((item, money) => {
    const expected = saleOfState(makeState({ ...viewOf(item, tokenOf) })).value ?? 0;
    planned.add(expected);
    gap.add(money - expected);
  });
  const e = route.earnings!;
  const crafted = (route.price! + expectedTotal(planChain(route.world.graph, route.solution, [route.state]), () => 0, "costs")[route.state]!) / e.sold;
  const { mean: spend, eightInTen } = facts.find((f) => f.startId === route.start.id)!.moneyNeeded;
  const [profit, name] = [e.perBase / e.sold, route.start.label];
  if (whittles && r.meanSpend < spend) assert.ok(r.spendError <= MOST_NOISE * spend && r.meanSpend > (1 - WHITTLING_CARE) * spend, `${name}: a careful plan, ${r.meanSpend} for ${spend}`);
  else within(`${name}: spend`, { mean: r.meanSpend, error: r.spendError }, spend, spend);
  // spending goes up in steps of a base or an orb, so a budget may cover more than it promises, but one a step smaller must not
  const [enough, less] = [r.covered(eightInTen * 1.001), r.covered(eightInTen * 0.9)];
  assert.ok(enough >= 0.8 - BUDGET_NOISE && (whittles || less <= 0.8 + BUDGET_NOISE), `${name}: what covers eight in ten, ${eightInTen} covers ${enough} and a tenth less ${less}`);
  // what goes in before the sale is part of the budget, and already taken off what the plan thinks an item brings
  within(`${name}: which items are sold`, planned, profit + crafted, profit + crafted, MOST_NOISE_SOLD);
  within(`${name}: what they bring`, gap, 0, profit + crafted);
  // time decides the ranking, and a wrong time would not show in the money
  near(r.seconds / (e.seconds / e.sold), 1, `time up to a sale, ${name}`, 0.04);
  return `${r.profit.toFixed(2)} against ${profit.toFixed(2)}`;
}

/** Sold by the damage that really rolled, runes and Divine Orbs included. At item level 81 the best % physical can't roll. */
function soldByDamage(cat: CraftCatalog): string[] {
  const sale = saleOf(cat, { pp1: 5, pp2: 2, pp3: 1, pp4: 0.3 });
  const lower: StartOption = { ...magicTop(2), id: "magic-81", label: "magic bow of item level 81", ilvl: 81, state: makeState({ rarity: "M", prefix: ["pp2"], suffix: ["ns1"] }) };
  const input = inputOf(cat, sale, [white, magicTop(6), { ...white, id: "white-81", label: "white bow of item level 81", ilvl: 81 }, lower]);
  const plan = planCraft(input, { closeCalls: false, walks: 10_000 });
  return plan.routes.map((route) => {
    const { target } = route.world.ctx;
    // few of the weaker bows bring much, so it takes more of them to tell
    return agree(plan, route, input.valuer(target), (onSold) => simulateWeapon({ route, prices: PRICES, sale: { ...sale, target }, runs: route.start.id === "white-81" ? 80_000 : 30_000, seed: 5, onSold }));
  });
}

/** Fewer classes, so that the plan can use every kind of currency and still be solved in a test. */
function smallBow(): TargetSpec {
  const { classes, results, ...rest } = physicalBow();
  const kept = classes.filter((c) => ["pp1", "pp2", "fp", "as", "aa", "lv"].includes(c.id));
  const useful = results.find((r) => r.id === "useful")!;
  const needs = useful.needs.map((n) => ({ ...n, anyOf: n.anyOf.filter((id) => kept.some((c) => c.id === id)) }));
  return { ...rest, classes: kept, results: [{ ...useful, full: true, needs: [...needs, { anyOf: ["lv"], count: 1 }] }, { ...useful, id: "most", grade: 1, acceptable: false, needs }] };
}

const EVERYTHING = { chaos: 0.02, "greater-chaos-orb": 0.05, "omen-of-whittling": 0.3, "fracturing-orb": 0.2, "sanguine-iron": 0.3, "perfect-essence-of-battle": 0.1, "astrids-creativity": 0.3, artificers: 0.01, regal: 0.02,
  annul: 0.5, "greater-essence-of-abrasion": 0.1, "greater-exalted-orb": 0.1, "omen-of-greater-exaltation": 0.3, "preserved-jawbone": 0.1, "omen-of-the-liege": 0.2, "omen-of-abyssal-echoes": 1 };
/** Cheap enough beside the rest that a plan reaches for them. */
const ERASURE = { "omen-of-sinistral-erasure": 0.05, "omen-of-dextral-erasure": 0.05 };

/** Sold by what the item is, so only odds, costs and rules are compared: Chaos, Whittling, marks, the orb, Astrid's. */
function everyCurrency(cat: CraftCatalog, used: Set<string>): string[] {
  const spec = smallBow();
  const base = inputOf(cat, saleOf(cat, {}), [magicTop(3)]);
  const nets: number[] = [];
  // leaving out what the best plan leans on makes the next one use something else
  const run = (without: readonly string[], seed: number, rules = PESSIMISTIC_RULES, more: Readonly<Record<string, number>> = {}): string => {
    const known = Object.fromEntries(Object.entries({ ...EVERYTHING, ...more }).filter(([id]) => !without.includes(id)));
    const prices = testPrices(known);
    const valuer: PlanInput["valuer"] = () => resultValuer(spec, (id) => ({ useful: priced(60), most: priced(12) })[id] ?? unpriced(id));
    const plan: CraftPlan = planCraft({ ...base, spec, prices, valuer, rules }, { closeCalls: false, walks: 10_000 });
    const route = plan.routes[0]!;
    nets.push(route.net!);
    if (rules.echoes === "every-reveal") {
      const { graph } = route.world;
      const acts = planChain(graph, route.solution, [route.state]).steps.flatMap((step, s) => (step ? [graph.edges[s]![route.solution.policy[s]!]!.action.id] : []));
      assert.ok(acts.includes("reveal.echoes"), "the omen is worth using even when every reveal takes it");
    }
    const counted: MaterialPrices = { quote: (id) => (used.add(id), prices.quote(id)) };
    const { target } = route.world.ctx;
    const valueOf = valuer(target);
    const tokenOf = tokenWith(target.classOf);
    return agree(plan, route, valueOf, (onSold) => simulateRoute({ cat, route, prices: counted, runs: 15_000, seed, onSold, sell: (item) => ({ paid: valueOf(makeState({ ...viewOf(item, tokenOf) })).value ?? 0, spent: 0 }) }), !without.includes("omen-of-whittling"));
  };
  const lines = [run([], 5), run(["sanguine-iron", "omen-of-whittling", "greater-essence-of-abrasion"], 6), run(["fracturing-orb", "sanguine-iron", "omen-of-whittling"], 7),
    // the reroll omen paid for before the options show
    run(["sanguine-iron", "omen-of-whittling", "greater-essence-of-abrasion"], 8, rulesOf("echoes-every-reveal")),
    run(["sanguine-iron", "omen-of-whittling", "fracturing-orb"], 9, PESSIMISTIC_RULES, ERASURE)];
  assert.ok(nets[3]! < nets[1]!, "an omen that any reveal takes is worth less");
  return lines;
}

/** Review finding 9: what a move costs comes from its name, and the game's limits are checked move by move. */
function ledger(cat: CraftCatalog): void {
  assert.deepEqual(materialsOf("chaos.greater+whittling"), ["greater-chaos-orb", "omen-of-whittling"]);
  assert.deepEqual(materialsOf("bone.p+dextral+amanamu"), ["preserved-jawbone", "omen-of-dextral-necromancy", "omen-of-the-liege"]);
  assert.deepEqual(materialsOf("exalt.perfect+two+sinistral"), ["perfect-exalted-orb", "omen-of-greater-exaltation", "omen-of-sinistral-exaltation"]);
  assert.deepEqual([materialsOf("reveal"), materialsOf("reveal.echoes")], [[], ["omen-of-abyssal-echoes"]]);
  assert.deepEqual(materialsOf("annul.light"), ["annul", "omen-of-light"]);
  assert.deepEqual(materialsOf("mark.35.suffix.ns1"), ["sanguine-iron"]);
  const { target } = buildWorld(inputOf(cat, saleOf(cat, {}), [])).ctx;
  const w: MoveWorld = { ...realWorld(cat, target, PESSIMISTIC_RULES), random: () => 0.5, tokenOf: tokenWith(target.classOf) };
  const mod = (n: number, flags: Partial<RealMod> = {}): RealMod => ({ kind: "mod", side: n < 3 ? "prefix" : "suffix", modId: Object.keys(cat.mods)[0]!, level: 1, groups: [`g${n}`], crafted: false, desecrated: false, locked: false, ...flags });
  const rare = (slots: RealMod[], more: Partial<Item> = {}): Item => ({ ...newItem(), rarity: "R", slots, ...more });
  const refuses = (item: Item, id: string, why: RegExp): void => assert.throws(() => perform(w, item, id), why, id);
  refuses(rare([mod(0, { crafted: true })]), "write.perfect-essence-of-battle", /crafted limit/);
  refuses(rare([mod(0, { desecrated: true })]), "bone.p", /one desecrated mod/);
  refuses(rare([mod(0, { locked: true }), mod(1), mod(2), mod(3), mod(4)]), "fracture", /fractured/);
  refuses(rare([0, 1, 2, 3, 4, 5].map((n) => mod(n))), "exalt.greater", /no room/);
  refuses(rare([mod(0)], { sockets: 0 }), "socket.astrid", /no socket/);
  // round 4: item levels, and what a mark may replace
  const at = (ilvl: number, item: Item, id: string, why: RegExp): void => assert.throws(() => perform({ ...w, ilvl }, item, id), why, `${id} at ${ilvl}`);
  const real = { modId: "LocalAddedPhysicalDamage5" };
  const first = mod(0, real);
  at(49, rare([first]), "exalt.perfect", /needs item level 50/);
  at(43, { ...newItem() }, "transmute.greater", /needs item level 44/);
  at(65, rare([first]), "bone.g", /needs item level 64 or less/);
  at(64, rare([first]), "bone.p+amanamu", /no lich mod below/);
  at(39, rare([first]), "bone.a", /needs item level 40/);
  at(34, rare([first]), `mark.35.prefix.${w.tokenOf(first)}`, /needs item level 35/);
  const [crafted, hidden]: [RealMod, HiddenMod] = [mod(0, { ...real, crafted: true }), { kind: "hidden", side: "suffix", bone: "p", lich: null }];
  refuses(rare([crafted]), `mark.35.prefix.${w.tokenOf(crafted)}`, /a crafted mod can't be marked/);
  refuses({ ...rare([]), slots: [hidden] }, `mark.35.suffix.${w.tokenOf(hidden)}`, /an unrevealed mod can't be marked/);
  const high = Object.entries(cat.mods).find(([, m]) => m.level === 82)![0];
  assert.throws(() => checkItem(rare([{ ...mod(0), modId: high }]), w.pool, "a test", 81), /above the item's level/);
  assert.throws(() => checkItem(rare([mod(0), { ...mod(1), groups: ["g0"] }]), w.pool, "a test", 82), /two mods of one group/);
}

/** Round 6: the simulator reads its own pool, so the solver's has to be the same without being copied. */
function poolsAgree(cat: CraftCatalog): void {
  const spec = physicalBow();
  const weights = syntheticWeights(cat, spec.itemClass, spec.base);
  const top = "LocalIncreasedPhysicalDamagePercent8";
  const listOf = (families: readonly PoolFamily[]): string[] => families.flatMap((f) => f.tiers.map((t) => `${f.side} ${[...f.groups].sort().join("+")} ${f.lich} ${t.modId} ${t.level} ${t.weight}`)).sort();
  for (const ilvl of [40, 64, 81, 82]) {
    const target = compileTarget({ cat, spec: { ...spec, ilvl }, weights });
    const { pool, writes } = realWorld(cat, target, PESSIMISTIC_RULES);
    assert.deepEqual(listOf(target.families), listOf(pool.families), `what a bow of item level ${ilvl} can roll`);
    assert.deepEqual(target.writes.map((w) => `${w.itemId} ${w.modId}`).sort(), writes.map((w) => `${w.itemId} ${w.modId}`).sort(), `what essences write at ${ilvl}`);
    assert.equal(pool.families.some((f) => f.tiers.some((t) => t.modId === top)), ilvl === 82, `170-179% physical at ${ilvl}`);
  }
}

/** Round 6: with an Erasure omen Whittling takes the lowest mod of one side, on the real item too. */
function whittleOneSide(cat: CraftCatalog): void {
  const { target } = buildWorld(inputOf(cat, saleOf(cat, {}), [])).ctx;
  const w: MoveWorld = { ...realWorld(cat, target, PESSIMISTIC_RULES), random: seededRandom(4), tokenOf: tokenWith(target.classOf) };
  assert.deepEqual(materialsOf("chaos.greater+whittling+dextral"), ["greater-chaos-orb", "omen-of-whittling", "omen-of-dextral-erasure"]);
  const mod = (modId: string): RealMod => ({ kind: "mod", side: cat.mods[modId]!.side, modId, level: cat.mods[modId]!.level, groups: cat.mods[modId]!.groups, crafted: false, desecrated: false, locked: false });
  const [high, low] = ["LocalIncreasedPhysicalDamagePercent7", "LocalAddedPhysicalDamage5"].map(mod);
  const suffixes = [mod("LocalIncreasedAttackSpeed3"), mod("LocalIncreasedAttackSpeed5")];
  const left = (id: string): string[] => {
    const item: Item = { ...newItem(), rarity: "R", slots: [high!, low!, { ...suffixes[0]!, groups: ["a"] }, { ...suffixes[1]!, groups: ["b"] }] };
    const before = item.slots.map((s) => (s.kind === "mod" ? s.modId : ""));
    perform(w, item, id);
    return before.filter((x) => !item.slots.some((s) => s.kind === "mod" && s.modId === x));
  };
  assert.deepEqual(left("chaos.greater+whittling+sinistral"), [low!.modId], "the lowest prefix, though a suffix is lower");
  assert.deepEqual(left("chaos.greater+whittling+dextral"), [suffixes[0]!.modId], "the lowest suffix");
}

export function runSimulatorCases(cat: CraftCatalog): string {
  ledger(cat);
  poolsAgree(cat);
  whittleOneSide(cat);
  const used = new Set<string>();
  const lines = [...soldByDamage(cat), ...everyCurrency(cat, used)];
  for (const id of ["chaos", "greater-chaos-orb", "omen-of-whittling", "fracturing-orb", "sanguine-iron", "astrids-creativity", "omen-of-sinistral-erasure", "omen-of-dextral-erasure"]) assert.ok(used.has(id), `the simulated plans use ${id}`);
  return lines.join(", ");
}
