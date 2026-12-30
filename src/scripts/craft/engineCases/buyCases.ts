import assert from "node:assert/strict";
import { buildPlanDocument } from "../../../core/craft/engine/documentBuild";
import { compareWithBuying, type FinishedMarket, type FinishedSearch } from "../../../core/craft/engine/buyCompare";
import type { CompiledTarget } from "../../../core/craft/engine/compile";
import { goalTarget, type CraftGoalInput } from "../../../core/craft/engine/goal";
import { buildWorld, type PlanInput } from "../../../core/craft/engine/plan";
import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import type { StepQuote } from "../../../core/craft/pricing/steps";
import { aimText, buyingText, planText } from "../../../core/craft/engine/report";
import { makeState } from "../../../core/craft/engine/state";
import { lastsAnHour, supplyFacts } from "../../../core/craft/engine/supply";
import { planCraft } from "../../../core/craft/engine/verdict";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { LEAGUE, near, priced, priceSteps, syntheticWeights, testPrices, TOY_CATALOG, TOY_WEIGHTS, unpriced } from "./fixtures";
import { magicHit, toyInput, white } from "./handCases";
import { inputOf, saleOf } from "./weaponCases";

/** Round 6: a plan is held against buying the finished item, and against how many bases are for sale. */

const quoteOf = (value: number): StepQuote => {
  const { quote } = priceSteps([[0, value]])[0]!;
  return quote.status === "priced" ? { ...quote, kind: "ask", sellers: 20, matched: 500 } : quote;
};
const search = (at: number, value: number | null, side: string | null = null): FinishedSearch => ({ id: `rare-${at}${side ? `-${side}` : ""}`, label: `rare bow, ${at}+ physical DPS${side ? " and +2 attack levels" : ""}`, at, side, quote: value == null ? unpriced("nobody asked") : quoteOf(value) });

/** Finished items of one strength, give or take: 1 in 5 weaker, 1 in 5 stronger. */
const marketOf = (searches: readonly FinishedSearch[], middle: number, around = 10): FinishedMarket => ({
  league: LEAGUE, searches,
  covers: (modId) => (modId === "EssenceAttackSkillLevel1H1" ? { side: "lv" } : /Physical|Toy/.test(modId) ? "damage" : null),
  dpsOf: () => () => [{ p: 0.2, pdps: middle - around }, { p: 0.6, pdps: middle }, { p: 0.2, pdps: middle + around }],
});

type Wanted = CraftGoalInput["wanted"][number];

/** A bow goal: one % physical mod and, if asked, +2 attack levels. */
function goalAt(cat: CraftCatalog, levels: boolean): CompiledTarget {
  const damage: Wanted = { side: "prefix", anyOf: [{ mod: "#% increased Physical Damage", minTier: 2 }] };
  const attackLevels: Wanted = { side: "suffix", anyOf: [{ mod: "+2 to Level of all Attack Skills" }] };
  const { spec } = goalTarget(cat, { label: "a bow", itemClass: "Bows", base: "Warmonger Bow", ilvl: 82, wanted: levels ? [damage, attackLevels] : [damage] });
  return buildWorld({ ...inputOf(cat, saleOf(cat, {}), []), spec, weights: syntheticWeights(cat, spec.itemClass, spec.base) }).ctx.target;
}

function comparisons(cat: CraftCatalog): void {
  const [plain, withLevels] = [goalAt(cat, false), goalAt(cat, true)];
  const endOf = (t: CompiledTarget): Array<{ state: ReturnType<typeof makeState>; share: number }> => {
    const wanted = [...t.classes.values()].filter((c) => c.role === "key" || c.role === "accepted");
    const crafted = new Set(t.writes.map((w) => w.classId));
    const on = (side: "prefix" | "suffix"): string[] => wanted.filter((c) => c.side === side).map((c) => (crafted.has(c.id) && side === "suffix" ? `${c.id}:c` : c.id)).slice(0, 1);
    return [{ state: makeState({ rarity: "R", prefix: on("prefix"), suffix: on("suffix") }), share: 1 }];
  };
  const at = (t: CompiledTarget, m: FinishedMarket, cost: number): NonNullable<ReturnType<typeof compareWithBuying>> => compareWithBuying(m, t, endOf(t), { money: cost, seconds: 0 }, { rate: 0, buying: 60 })!;
  const steps = [search(400, 2), search(500, 10), search(600, 40)];

  const like = at(plain, marketOf(steps, 450), 12);
  assert.deepEqual([like.dps.typical, like.dps.low, like.dps.high], [450, 440, 460], "what the finished bows have");
  assert.ok(like.same!.value > 2 && like.same!.value < 10 && like.same!.from.length === 2, "one like it lies between two searches");
  assert.equal(like.decision, "buy");
  assert.equal(at(plain, marketOf(steps, 450), 3).decision, "craft", "cheaper than any like it");

  // attack levels were only ever searched for at 500: at 450 there is a floor, not a price
  const levels = [...steps, search(500, 14, "lv")];
  const open = at(withLevels, marketOf(levels, 450), 12);
  assert.equal(open.same, null, "a bow without the mod is not one like it, nor is a stronger one");
  assert.ok(open.floor!.value < 10 && open.missing.length === 1, `without ${open.missing.join()}`);
  assert.deepEqual([open.stronger!.value, open.stronger!.search.at], [14, 500]);
  assert.equal(open.decision, "not-measured");
  assert.match(buyingText(open), /nobody measured what one like it costs.*but without .*at least about that.*a stronger one, "rare bow, 500\+/i);
  assert.equal(at(withLevels, marketOf(levels, 450), 16).decision, "buy", "a stronger one with every wanted mod for less");
  assert.equal(at(withLevels, marketOf(levels, 450), 1).decision, "craft", "cheaper than even one without the mod");
  const elsewhere = at(withLevels, { ...marketOf(levels, 150), covers: () => null }, 12);
  assert.ok(elsewhere.floor === null && elsewhere.stronger === null && elsewhere.missing.length === 2, "weaker than any search asked for, with mods none of them names: nothing is known");
  assert.match(buyingText(elsewhere), /no search covers an item with .* and .* at that physical DPS/);
  const near500 = at(withLevels, marketOf(levels, 495), 16);
  assert.ok(near500.decision === "buy" && near500.stronger!.beats === 0.8, "one in five turns out stronger still, and it says so");
  assert.equal(at(withLevels, marketOf(levels, 505), 16).stronger, null, "weaker than the usual finished one");
  assert.equal(at(withLevels, marketOf([search(400, null), search(500, null, "lv")], 450), 1).decision, "not-measured", "no price is not a price of 0");
}

/** One try in ten hits, at 2 div a try: 20 div for the finished item. */
function verdicts(): void {
  const planAt = (ask: number | null): { input: PlanInput; plan: ReturnType<typeof planCraft>; doc: PlanDocument } => {
    const input = { ...toyInput({ prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: {}, goal: "own-use" }), finishedMarket: marketOf([search(400, ask), search(500, ask == null ? null : ask * 5)], 400) };
    const plan = planCraft(input, { closeCalls: false, walks: 1_000 });
    const doc = buildPlanDocument({ id: "toy", title: "Toy", league: LEAGUE, now: 7_200_001, cat: TOY_CATALOG, weights: TOY_WEIGHTS, bases: [{ base: "Toy Bow", input, plan }], saleShares: [], sales: [], otherMaterials: [], assumptions: [], leftOut: [], notes: [] });
    return { input, plan, doc };
  };
  const [cheap, dear, unknown] = [planAt(12), planAt(50), planAt(null)];
  assert.deepEqual([cheap, dear, unknown].map((x) => x.doc.verdict!.kind), ["buy", "craft", "unknown"], "a goal's verdict rests on what buying costs");
  assert.deepEqual([cheap, dear, unknown].map((x) => x.doc.buying!.decision), ["buy", "craft", "not-measured"]);
  near(cheap.doc.buying!.craftCost, 20, "what crafting costs", 0.01);
  const [from] = cheap.doc.buying!.same!.from;
  assert.ok(from!.minDps === 400 && from!.ageHours === 2 && from!.sellers === 20 && from!.matched === 500, "the search, its age and its sample");
  assert.ok(unknown.plan.verdict.kind === "unknown", "nobody measured it");
  near(unknown.plan.verdict.kind === "unknown" ? unknown.plan.verdict.breakEven!.value : 0, 20, "worth it only above the cost", 0.01);
  assert.match(planText(cheap.input, cheap.plan), /^BUY /);
  assert.match(planText(unknown.input, unknown.plan), /Craft only if one like it costs more than 20\.0 div/);
}

/**
 * Round 8. Ten bases at a minute and ten orbs at 3 s: 20 div and 630 s, which at 0.01 div a second make
 * 26.3. Buying takes a minute too, so an ask of 25.7 comes to the same.
 */
function timeCounts(): void {
  const timed = (more: Partial<PlanInput>): PlanInput => ({ ...toyInput({ prices: testPrices({ transmute: 1 }, 1_000), starts: [white(priced(1))], sale: {}, goal: "own-use", times: { click: 3, reveal: 10, buy: 60, sell: 120 } }), rate: 0.01, ...more });
  const measured = (ask: number | null): PlanInput => timed({ finishedMarket: marketOf([search(400, ask), search(500, ask == null ? null : ask * 5)], 400) });
  const kindOf = (input: PlanInput): string => planCraft(input, { closeCalls: false, walks: 500 }).verdict.kind;
  assert.deepEqual([23, 25.6, 25.8].map((ask) => kindOf(measured(ask))), ["buy", "buy", "craft"], "dearer than the money a craft takes, but not than the money and the time");
  assert.deepEqual([23, 25.6, 25.8].map((ask) => kindOf(timed({ buyFinished: priced(ask) }))), ["buy", "buy", "craft"], "the same for one stated price");
  const named = planCraft(timed({ buyFinished: priced(23) }), { closeCalls: false, walks: 500 }).verdict;
  near(named.kind === "buy" ? named.price : 0, 23, "the price named is the ask, without the minute");
  // an owned base is tried once, and nine times in ten the player buys: the minute is time, not money
  const { spent } = planCraft(timed({ starts: [{ ...white(priced(0)), owned: true }], buyFinished: priced(15) }), { closeCalls: false, walks: 500 }).best!;
  near(spent!.money, 1 + 0.9 * 15, "one orb and nine buys in ten", 1e-3);
  near(spent!.seconds, 3 + 0.9 * 60, "a click and nine minutes in ten", 1e-3);
  const documentAt = (input: PlanInput): { doc: PlanDocument; plan: ReturnType<typeof planCraft> } => {
    const plan = planCraft(input, { closeCalls: false, walks: 500 });
    return { plan, doc: buildPlanDocument({ id: "toy", title: "Toy", league: LEAGUE, now: 0, cat: TOY_CATALOG, weights: TOY_WEIGHTS, bases: [{ base: "Toy Bow", input, plan }], saleShares: [], sales: [], otherMaterials: [], assumptions: [], leftOut: [], notes: [] }) };
  };
  const { doc } = documentAt(measured(null));
  near(doc.verdict.breakEven!.value, 25.7, "the turning point holds the time", 0.01);
  const stated = planCraft(timed({ buyFinished: unpriced("nobody asked") }), { closeCalls: false, walks: 500 }).verdict;
  near(stated.kind === "unknown" ? stated.breakEven!.value : 0, 25.7, "for a price nobody knows too", 0.01);
  const { craftCost, craftSeconds, craftWithTime, worthPaying, buySeconds } = doc.buying!;
  [[craftCost, 20], [craftSeconds!, 630], [craftWithTime!, 26.3], [worthPaying!, 25.7], [buySeconds!, 60]].forEach(([is, should]) => near(is!, should!, `${should}`, 0.05));
  assert.match(doc.verdict.text, /costs more than 25\.7 div: crafting it takes 20\.0 div and 1[01] minutes of your time, 26\.3 div together at 36 div an hour\. The 1 minute that buying takes is already taken off/);
  assert.match(documentAt(measured(23)).doc.verdict.text, /^BUY .* for about 23\.0 div\. .* costs 20\.0 div and 1[01] minutes of your time, 26\.3 div together .*Buying takes about 1 minute, which is counted too/);

  // a ready one for 22 takes a minute: dearer in money than ten bases, cheaper with the time
  const { plan } = documentAt(timed({ starts: [white(priced(1)), magicHit(priced(22))] }));
  assert.equal(plan.best!.start.id, "magic");
  assert.match(aimText(plan, plan.best!), /^With your time counted at 36 div an hour, these steps are the cheapest of all the ways tried\. Starting with the .* costs less money but more time: 20\.0 div and 1[01] minutes, against 22\.0 div and 1 minute with the /);
  const untimed = planCraft(timed({ rate: 0 }), { closeCalls: false, walks: 100 });
  assert.equal(aimText(untimed, untimed.best!), "These steps are the cheapest of all the ways tried.");
}

/** 3 div a base, 10 bases a sale. Three listings are read, two of them worth buying. */
function supply(): void {
  const at = (asks: readonly number[] | null, buy: number): { doc: PlanDocument; route: NonNullable<ReturnType<typeof planCraft>["best"]>; text: string } => {
    const start = { ...white(priced(1)), ...(asks ? { supply: { asks, matched: 546 } } : {}) };
    const input = toyInput({ prices: testPrices({ transmute: 1 }), starts: [start], sale: { hit: priced(50) }, times: { click: 1e-6, reveal: 1e-6, buy, sell: 1e-6 } });
    const plan = planCraft(input, { closeCalls: false, walks: 1_000 });
    const doc = buildPlanDocument({ id: "toy", title: "Toy", league: LEAGUE, now: 0, cat: TOY_CATALOG, weights: TOY_WEIGHTS, bases: [{ base: "Toy Bow", input, plan }], saleShares: [], sales: [], otherMaterials: [], assumptions: [], leftOut: [], notes: [] });
    return { doc, route: plan.best!, text: planText(input, plan) };
  };
  const short = at([1, 2, 6], 60);
  const facts = supplyFacts(short.route)!;
  assert.deepEqual([facts.read, facts.matched, facts.worthBuying], [3, 546, 2], "4 is the most a base may cost");
  near(facts.total, 3 + 2, "what those two bring together");
  near(facts.sales, 0.2, "a tenth of a sale each");
  assert.equal(short.doc.starts[0]!.perHour, null, "two bases don't last an hour");
  assert.deepEqual([short.doc.starts[0]!.supply!.matched, short.doc.starts[0]!.supply!.total], [546, 5]);
  assert.match(short.text, /3\.0 div per base, 30\.0 div per sale; 2 of the 3 cheapest listings \(546 in all\)/);
  assert.ok(!/per hour of handling/.test(short.text));
  const long = at([1, 1, 1], 1_300);
  assert.ok(lastsAnHour(long.route) && long.doc.starts[0]!.perHour != null, "three at 22 minutes each do");
  assert.match(long.text, /per base, .* per sale, .* per hour of handling/, "the hour comes last");
  const unread = at(null, 60);
  assert.ok(lastsAnHour(unread.route) === null && unread.doc.starts[0]!.supply === undefined, "nobody read listings: nothing is said about them");
}

export function runBuyCases(cat: CraftCatalog): void {
  comparisons(cat);
  verdicts();
  timeCounts();
  supply();
}
