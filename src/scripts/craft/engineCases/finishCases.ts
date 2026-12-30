import assert from "node:assert/strict";
import { compareWithBuying, type BuyComparison, type FinishedMarket, type FinishedSearch } from "../../../core/craft/engine/buyCompare";
import { expectedUses, planChain, type Chain, type Step } from "../../../core/craft/engine/chain";
import { buildPlanDocument } from "../../../core/craft/engine/documentBuild";
import { bandsMerged } from "../../../core/craft/engine/documentGroups";
import { followed, straysOf } from "../../../core/craft/engine/documentLayout";
import { worthOver } from "../../../core/craft/engine/measuredExtras";
import { modName } from "../../../core/craft/engine/modText";
import { buildWorlds, type PlanInput, type Route } from "../../../core/craft/engine/plan";
import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import type { SocketFill } from "../../../core/craft/engine/prices";
import { ASSUMPTIONS, textOf } from "../../../core/craft/engine/remarks";
import { aimText, buyingText, planText, rankingText } from "../../../core/craft/engine/report";
import { allSlots, makeState, slotInfo } from "../../../core/craft/engine/state";
import { defineTarget } from "../../../core/craft/engine/target";
import type { EngineState } from "../../../core/craft/engine/types";
import { planCraft, type CraftPlan } from "../../../core/craft/engine/verdict";
import { LEAGUE, near, priced, priceSteps, testPrices, TOY_CATALOG, TOY_WEIGHTS } from "./fixtures";
import { magicHit, toyInput, toyPlan, white } from "./handCases";

/** Round 7: what a goal plan tells the player at its end, beside a price, and where it has no step. */

const quoteOf = (value: number, low = value, high = value): FinishedSearch["quote"] => {
  const { quote } = priceSteps([[0, value]])[0]!;
  return quote.status === "priced" ? { ...quote, low, high, kind: "ask", sellers: 20, matched: 500 } : quote;
};
const search = (at: number, quote: FinishedSearch["quote"]): FinishedSearch => ({ id: `rare-${at}`, label: `bow, ${at}+ physical DPS`, at, side: null, quote });

const has = (s: EngineState, classId: string): boolean => allSlots(s).some((t) => {
  const i = slotInfo(t);
  return i.kind === "mod" && i.classId === classId;
});

/** The top tier does 500, every other finished item 300. */
const marketOf = (searches: readonly FinishedSearch[], more: Partial<FinishedMarket> = {}): FinishedMarket => ({
  league: LEAGUE, searches, covers: () => "damage", dpsOf: () => (s) => [{ p: 1, pdps: has(s, "l") ? 300 : 500 }], ...more,
});

function toyDoc(input: PlanInput): { plan: CraftPlan; doc: PlanDocument; text: string } {
  const plan = planCraft(input, { closeCalls: false, walks: 4_000 });
  const doc = buildPlanDocument({ id: "toy", title: "Toy", league: LEAGUE, now: 0, cat: TOY_CATALOG, weights: TOY_WEIGHTS, bases: [{ base: "Toy Bow", input, plan }], saleShares: [], sales: [], otherMaterials: [], assumptions: [], leftOut: [], notes: [] });
  return { plan, doc, text: planText(input, plan) };
}

const RUNES: SocketFill = { materials: [{ id: "rune", label: "Rune", qty: 1 }, { id: "socketer", label: "Socketer", qty: 1 }], cost: 0.5 };
const TWO_SOCKETS = { ...white(priced(1)), state: makeState({ rarity: "N", sockets: 2 }) };

/** 20 for the hit, and two sockets at 0.5 each: every figure a player plans with holds the runes, once. */
function runesInGoals(): void {
  const base = toyInput({ prices: testPrices({ transmute: 1, rune: 0.4, socketer: 0.1 }), starts: [TWO_SOCKETS], sale: {}, goal: "own-use" });
  const finishedMarket = marketOf([search(300, quoteOf(100))]);
  const [bare, filled] = [toyDoc({ ...base, finishedMarket }), toyDoc({ ...base, finishedMarket, runes: RUNES })];
  near(filled.plan.best!.spent!.money, 21, "runes are part of the cost", 1e-6);
  near(filled.doc.buying!.craftCost, 21, "and of what buying is held against", 1e-6);
  const [without, needed] = [bare.doc, filled.doc].map((d) => d.starts[0]!.moneyNeeded!);
  near(needed!.mean - without!.mean, 1, "on average", 1e-3);
  near(needed!.eightInTen - without!.eightInTen, 1, "and for eight in ten", 1e-3);
  near(filled.plan.stats!.meanSpend - bare.plan.stats!.meanSpend, 1, "and in the budget the text prints", 1e-6);
  const used = new Map(filled.doc.starts[0]!.materials!.map((m) => [m.id, m.used]));
  assert.deepEqual([used.get("rune"), used.get("socketer")], [2, 2], "in the shopping list");
  const { steps } = filled.doc.plan!;
  const fill = steps.find((s) => s.action?.id === "socket.before-use")!;
  assert.deepEqual([fill.item.freeSockets, fill.action!.materials.map((m) => [m.id, m.qty])], [2, [["rune", 2], ["socketer", 2]]]);
  const kept = steps.find((s) => s.id === fill.leads![0]!.next.stepId)!;
  assert.deepEqual([kept.stop, kept.item.freeSockets, fill.alternatives.length], ["use", 0, 0], "then it is kept");
  assert.ok(steps.every((s) => s.stop !== "use" || s.item.freeSockets === 0), "nobody keeps a bow with empty sockets");
  assert.ok(steps.every((s) => s.leads?.every((l) => l.next.stop !== "use" || l.next.stepId !== null) ?? true), "or is sent past the step");
}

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

/** The top tier costs 20 and does 500; either costs 5, and three in four of them are the weak one. */
function plainBesideBetter(): void {
  const at = (ask: FinishedSearch["quote"] | null, withWorth = true): ReturnType<typeof toyDoc> => {
    const base = toyInput({ spec: TIERS, prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: {}, goal: "own-use" });
    const of = () => (s: EngineState) => ({ value: has(s, "k") ? 60 : 20, unknown: [] });
    return toyDoc({ ...base, ...(withWorth ? { worth: { of, over: worthOver(TIERS, buildWorlds(base), of)! } } : {}), finishedMarket: marketOf(ask ? [search(500, ask)] : []) });
  };
  const open = at(null);
  const { craftCost, finishedDps, plain } = open.doc.buying!;
  assert.deepEqual([Math.round(craftCost), finishedDps.typical, Math.round(plain!.craftCost)], [20, 500, 5]);
  near(plain!.finishedDps.typical, 350, "a quarter of the plain ones is as good", 8);
  assert.ok(open.plan.verdict.kind === "unknown");
  near(open.doc.verdict!.breakEven!.value, 5, "one that just meets the goal is held against the plain cost", 1e-3);
  assert.match(open.text, /craft only if one like that costs more than 5\.0 div to buy: crafting it takes 5\.0 div and .* of your time\. These steps make a better one: follow them only if one with about 500 physical DPS costs more than 20\.0 div/);
  assert.match(aimText(open.plan, open.plan.best!), /^These steps aim for a better item than the goal asks for: 20\.0 div and .*, for about 500 physical DPS\. The cheapest way to one that just meets the goal takes 5\.0 div and .*, for about 3\d\d\.$/);
  assert.match(aimText({ ...open.plan, buying: null }, open.plan.best!), /^These steps leave you best off of all the ways tried, what a better item is worth to you included\.$/, "not called the cheapest");
  assert.equal(at(null, false).doc.buying!.plain, undefined, "a plan that pays for nothing more is the plain one");
  assert.match(at(null, false).text, /Craft only if one like it costs more than 5\.0 div/);

  const buy = at(quoteOf(12));
  assert.deepEqual([buy.doc.verdict!.kind, buy.doc.buying!.decision], ["buy", "buy"]);
  assert.match(buy.text, /BUY .* for about 12\.0 div\. .* costs 20\.0 div and .* on average, .* about 500 physical DPS\. One that just meets the goal costs less to craft, 5\.0 div and .*, but has only about 3\d\d/, "why, although a plain one is cheaper");
  assert.match(at(quoteOf(4)).text, /Even one that just meets the goal, with about 3\d\d, costs 5\.0 div and .*, to craft/);
  const wide = at(quoteOf(12, 6, 30)).plan.verdict;
  assert.ok(wide.kind === "buy" && wide.price === 12, "the usual ask is the price named");
  // the usual ask decides, not the cheapest listing
  const range = at(quoteOf(24, 12, 30));
  assert.deepEqual([range.doc.verdict!.kind, range.doc.buying!.same!.low], ["craft", 12]);
}

/** What a search left open is said, and so is damage the figure leaves out. */
function whatWasAsked(): void {
  const plan = toyPlan({ spec: TIERS, prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: {}, goal: "own-use" });
  const { target } = plan.best!.world.ctx;
  const at = (m: FinishedMarket): BuyComparison => compareWithBuying(m, target, [{ state: makeState({ rarity: "M", prefix: ["l"] }), share: 1 }], { money: 20, seconds: 0 }, { rate: 0, buying: 60 })!;
  const stronger = at(marketOf([search(400, quoteOf(12))]));
  assert.deepEqual([stronger.same, stronger.stronger!.unasked, stronger.notInDps], [null, ["top tier or low tier"], []]);
  assert.match(buyingText(stronger), /The search did not ask for "top tier or low tier", so it also finds items without it/);
  assert.ok(!/comes on top/.test(buyingText(stronger)));
  const elemental = at(marketOf([], { covers: () => null, addsOther: () => true }));
  assert.match(buyingText(elemental), /only its physical damage is counted: what it does with "top tier or low tier" comes on top and is not in that figure/i);
}

const step = (to: number[], p: number[]): Step => ({ to, p, cost: 1, seconds: 1, rerolls: 0 } as unknown as Step);

/** 0 leads to 1 and 2; 1 goes back to 0 half the time, and nothing in a quarter of its uses. */
function usesByHand(): void {
  const chain = { steps: [step([1, 2], [0.5, 0.5]), step([1, 0, 2], [0.25, 0.5, 0.25]), null], groups: { order: Int32Array.of(2, 0, 1), ends: [1, 3] } } as unknown as Chain;
  const uses = expectedUses(chain, 0);
  // the way back: 0.5 * 2/3 of all starts return
  near(uses[0]!, 1.5, "starts", 1e-6);
  near(uses[1]!, 1, "0.75 visits of 4/3 uses", 1e-6);
  near(uses[2]!, 1, "every walk ends", 1e-6);
}

/** One base in ten hits. A gap at the hit is met by every finished item, one at the miss by nine bases in ten. */
function straysByHand(): void {
  const route: Route = toyPlan({ prices: testPrices({ transmute: 1 }), starts: [white(priced(1))], sale: {}, goal: "own-use" }).best!;
  const chain = planChain(route.world.graph, route.solution, [route.state]);
  const all = [...chain.groups.order];
  const groupOf = new Map(all.map((s) => [s, s]));
  const hit = all.find((s) => route.solution.exits[s]?.kind === "use" && !chain.steps[s])!;
  const without = (gap: (s: number) => boolean): { perBase: number; perItem: number } => straysOf({ chain, route }, groupOf, new Set(all.filter((s) => !gap(s))));
  assert.equal(without(() => false).perItem, 0);
  near(without((s) => s === hit).perBase, 0.1, "one base in ten", 1e-9);
  near(without((s) => s === hit).perItem, 1, "but every finished item", 1e-9);
  // the same for the player, who can also be told by a line, or find a step no line names
  const everyone = new Set(all);
  const goes = (steps: readonly number[], lines: ReadonlySet<number>): ReturnType<typeof followed> => followed({ chain, route }, groupOf, new Map(steps.map((s) => [s, lines])));
  const missed = all.filter((s) => s !== hit);
  near(goes(missed, everyone).perItem, 0, "a line says to keep it", 1e-9);
  near(goes(missed, new Set(missed)).perItem, 1, "without a line or a step he is lost at the hit", 1e-9);
  near(goes(all, new Set([hit])).unlisted, 9, "nine misses per finished item, each with a step no line names", 1e-6);
  near(goes(all, everyone).unlisted, 0, "all of it listed", 1e-9);
  near(without((s) => s !== hit && !chain.steps[s]).perItem, 0.9, "a miss stops nine first bases in ten", 1e-9);
}

/** The start that wins by the hour is not the one that brings most per base, and the player is told. */
function ranking(): void {
  const { routes, best } = toyPlan({ prices: testPrices({ transmute: 1 }), starts: [white(priced(1)), magicHit(priced(40))], sale: { hit: priced(50) }, times: { click: 3, reveal: 10, buy: 60, sell: 120 } });
  assert.equal(best!.start.id, "magic");
  assert.match(rankingText(routes, best!)!, /ranked by profit for your time.* Per sale the white leaves more, 30\.0 div against 10\.0 div, but takes .* a sale instead of/);
  assert.equal(rankingText([best!], best!), null, "nothing to rank");
}

function words(): void {
  assert.deepEqual(bandsMerged(["110-119% Physical Damage", "170-179% Physical Damage", "Attack Speed"]), ["110-179% Physical Damage", "Attack Speed"]);
  assert.deepEqual(bandsMerged(["flat Physical Damage, best tier", "flat Physical Damage, second or third tier"]), ["flat Physical Damage"]);
  assert.deepEqual(["Adds (13-20) to (24-35) Fire Damage", "(17-19)% increased Attack Speed", "+(10-13) to Dexterity"].map(modName), ["flat Fire Damage", "Attack Speed", "Dexterity"]);
  for (const text of ["on 99% of worn bows", "see 12:34"]) assert.throws(() => textOf(text), /belongs with the evidence/, "not even in the notes for developers");
  for (const a of ASSUMPTIONS) assert.ok((a.plain?.length ?? 0) <= 200, `short enough to read: ${a.plain}`);
}

export function runFinishCases(): void {
  runesInGoals();
  plainBesideBetter();
  whatWasAsked();
  usesByHand();
  straysByHand();
  ranking();
  words();
}
