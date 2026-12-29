/* Cost levels of the recipe list: tier boundaries, lower bounds, unpriced, budget fit and ordering,
 * and the budget's Chaos/Divine conversion, net-worth default and field. No DB, no network. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import {
  budgetFit,
  entryCost,
  groupByTier,
  sumCost,
  tierOfCost,
  TIER_FLOOR_DIV,
  type CostPart,
  type EntryCost,
} from "../core/craftCostTier";
import { fromDiv, needAmount, resolveBudget, storedBudgetSchema, switchUnit, toDiv, type StoredBudget } from "../lib/craftBudget";

const { BudgetControl } = require("../components/craft/cost/BudgetControl") as typeof import("../components/craft/cost/BudgetControl");

const part = (label: string, div: number | null): CostPart => ({ label, div });
const cost = (base: number | null, mats: number | null = 0.1, hitRate = 0.25): EntryCost =>
  entryCost([part("the base", base), part("Orb", mats)], hitRate);

function testTierBoundaries(): void {
  assert.deepEqual(TIER_FLOOR_DIV, { budget: 1, investment: 10, endgame: 40 });
  const cases: Array<[number, string]> = [
    [0.001, "starter"], [0.999, "starter"], [1, "budget"], [9.999, "budget"],
    [10, "investment"], [39.999, "investment"], [40, "endgame"], [900, "endgame"],
  ];
  for (const [div, tier] of cases) assert.equal(tierOfCost({ knownDiv: div, complete: true }), tier, `${div} div`);
  assert.equal(tierOfCost({ knownDiv: 0.1 + 0.2 + 0.7, complete: true }), "budget", "summed parts that make exactly 1 are not Starter");
  assert.equal(tierOfCost({ knownDiv: null, complete: false }), "incomplete");
  // a lower bound places a craft only where it cannot be wrong: at the open-ended top level
  for (const div of [0.001, 0.999, 1, 10, 39.999]) assert.equal(tierOfCost({ knownDiv: div, complete: false }), "incomplete", `at least ${div} div`);
  for (const div of [40, 900]) assert.equal(tierOfCost({ knownDiv: div, complete: false }), "endgame", `at least ${div} div`);
}

function testLowerBoundsAndUnpriced(): void {
  const whole = sumCost([part("a", 2), part("b", 0.5)]);
  assert.deepEqual(whole, { knownDiv: 2.5, complete: true, missing: [], uncounted: [] });
  const noBase = entryCost([part("the base", null), part("Orb", 12)], 0.5);
  assert.deepEqual([noBase.knownDiv, noBase.complete, noBase.missing, noBase.tier], [12, false, ["the base"], "incomplete"], "an unknown base never looks cheap");
  assert.equal(cost(5, null).tier, "incomplete", "the same for a missing material");
  assert.equal(cost(null, 41).tier, "endgame", "the known part alone reaches the top level");
  assert.equal(noBase.perSuccessDiv, 24);
  const zero = sumCost([part("a", 0), part("b", 3)]);
  assert.deepEqual([zero.knownDiv, zero.complete, zero.missing], [3, false, ["a"]], "a 0 price is missing, never free");
  const none = entryCost([part("the base", null), part("Orb", null)], 0.3);
  assert.deepEqual([none.knownDiv, none.complete, none.perSuccessDiv, none.tier], [null, false, null, "incomplete"]);
  assert.equal(entryCost([], 0.3).tier, "incomplete", "nothing to price is not a free craft");
  assert.equal(entryCost([part("a", 1)], 0).perSuccessDiv, null, "a 0% hit rate has no average per success");
  assert.throws(() => entryCost([part("a", 1)], 1.5), /hit rate/);
}

/** A 0.35-quantity orb costs a whole one to start a try, and 0.35 of one on average. */
function testWholeOrbsVsAverage(): void {
  const c = entryCost([part("the base", 10), { label: "Perfect Orb", div: 40, averageDiv: 14 }], 0.5);
  assert.deepEqual([c.knownDiv, c.tier, c.perSuccessDiv], [50, "endgame", 48], "level and budget on whole orbs, the average on expected ones");
  assert.deepEqual(budgetFit(c, 30), { kind: "over", needDiv: 20, atLeast: false });
}

function testSwitchUnit(): void {
  const five: StoredBudget = { unit: "div", amount: 5 };
  assert.deepEqual(switchUnit(five, "chaos", 40), { unit: "chaos", amount: 200 }, "5 div is not 5 chaos");
  assert.deepEqual(switchUnit({ unit: "chaos", amount: 200 }, "div", 40), { unit: "div", amount: 5 });
  assert.equal(switchUnit(switchUnit({ unit: "chaos", amount: 1 }, "div", 40), "chaos", 40).amount, 1, "a round trip keeps the number");
  const kept = switchUnit(five, "chaos", null);
  assert.deepEqual(kept, { unit: "chaos", amount: 5, unconverted: true }, "no rate: kept and flagged");
  assert.deepEqual(switchUnit(kept, "div", null), { unit: "div", amount: 5, unconverted: false }, "straight back means what it meant");
  assert.equal(resolveBudget(switchUnit({ unit: "chaos", amount: 80 }, "div", null), null, null).unconverted, true);
  assert.deepEqual(switchUnit({ unit: "div" }, "chaos", null), { unit: "chaos" }, "the net-worth default is not a typed number");
  assert.deepEqual(switchUnit({ unit: "div", amount: null }, "chaos", 40), { unit: "chaos", amount: null });
  assert.equal(switchUnit(five, "div", null), five);
}

function testBudgetFit(): void {
  assert.deepEqual(budgetFit(cost(5), null), { kind: "no-budget" });
  assert.deepEqual(budgetFit(cost(0.9, 0.1), 1), { kind: "fits" }, "a cost equal to the budget fits");
  assert.deepEqual(budgetFit(cost(4, 1), 2), { kind: "over", needDiv: 3, atLeast: false });
  assert.deepEqual(budgetFit(cost(null, 5), 2), { kind: "over", needDiv: 3, atLeast: true }, "the known part alone is over");
  assert.deepEqual(budgetFit(cost(null, 1), 2), { kind: "unknown" }, "never call an unpriced craft affordable");
  assert.deepEqual(budgetFit(cost(null, null), 1000), { kind: "unknown" });
}

function testGroupingOrder(): void {
  const items = [
    { key: "over-budget-tier", c: cost(6) },
    { key: "fits-budget-tier", c: cost(2) },
    { key: "endgame", c: cost(80) },
    { key: "unpriced", c: cost(null, null) },
    { key: "partly-priced", c: cost(null, 0.2) },
    { key: "fits-starter", c: cost(0.2) },
    { key: "fits-budget-tier-2", c: cost(1.5) },
  ];
  const run = (onlyAffordable: boolean, keep: string[] = [], budgetDiv: number | null = 3) =>
    groupByTier(items, (i) => i.c, { budgetDiv, onlyAffordable, keep: (i) => keep.includes(i.key) });
  const flat = (l: ReturnType<typeof run>) => l.groups.map((g) => `${g.tier}:${g.rows.map((r) => r.item.key).join(",")}`);
  assert.deepEqual(flat(run(false)), [
    "starter:fits-starter",
    "budget:fits-budget-tier,fits-budget-tier-2,over-budget-tier",
    "endgame:endgame",
    "incomplete:unpriced,partly-priced",
  ], "cheapest tier first; inside it within budget first, then the caller's order");
  assert.deepEqual(run(false).hidden, { over: 0, unknown: 0 }, "nothing hides unless asked");
  assert.deepEqual(flat(run(true)), ["starter:fits-starter", "budget:fits-budget-tier,fits-budget-tier-2"]);
  assert.deepEqual(run(true).hidden, { over: 2, unknown: 2 });
  assert.deepEqual(flat(run(true, ["endgame"])).at(-1), "endgame:endgame", "an open card is never hidden");
  assert.deepEqual(flat(run(false, [], null))[0], "starter:fits-starter", "no budget keeps the cheapest tier first");
  assert.equal(flat(run(false, [], null)).at(-1), "incomplete:unpriced,partly-priced", "no budget keeps the caller's order");
}

function testBudget(): void {
  assert.equal(toDiv(80, "chaos", 40), 2);
  assert.equal(toDiv(80, "chaos", null), null, "no rate, no guess");
  assert.equal(toDiv(3, "div", null), 3);
  assert.equal(fromDiv(2, "chaos", 40), 80);
  assert.deepEqual(resolveBudget({ unit: "chaos", amount: 80 }, 500, 40), { unit: "chaos", amount: 80, budgetDiv: 2, source: "manual", rateMissing: false, sharePct: 10, unconverted: false });
  const noRate = resolveBudget({ unit: "chaos", amount: 80 }, null, null);
  assert.deepEqual([noRate.budgetDiv, noRate.rateMissing], [null, true]);
  const auto = resolveBudget({ unit: "div" }, 250, 40);
  assert.deepEqual([auto.amount, auto.budgetDiv, auto.source], [25, 25, "net-worth"], "10% of net worth until a number is typed");
  assert.equal(resolveBudget({ unit: "chaos" }, 250, 40).amount, 1000);
  assert.equal(resolveBudget({ unit: "chaos" }, 250, null).budgetDiv, 25, "the default is known in Divine without a Chaos rate");
  assert.equal(resolveBudget({ unit: "div", amount: null }, 250, 40).budgetDiv, null, "a cleared budget stays cleared");
  assert.equal(resolveBudget({ unit: "div" }, null, 40).source, "none");
  assert.equal(resolveBudget({ unit: "div", amount: 0 }, 250, 40).budgetDiv, 0);
  assert.ok(!storedBudgetSchema.safeParse({ unit: "ex", amount: 1 }).success);
  assert.ok(!storedBudgetSchema.safeParse({ unit: "div", amount: -1 }).success);
  assert.equal(needAmount(3, "div", 40), "3 div");
  assert.equal(needAmount(1, "chaos", 40), "40 chaos");
  assert.equal(needAmount(0.001, "div", 40), "0.01 div", "a shortfall never rounds down to nothing");
  assert.equal(needAmount(2, "chaos", null), "2 div");
}

/** The budget field of Craft moves: what it shows, and what it says when a number could not be converted. */
function testBudgetControl(): void {
  const budgetOf = (stored: StoredBudget, chaosPerDivine: number | null) => ({
    ...resolveBudget(stored, null, chaosPerDivine), chaosPerDivine, setAmount: () => undefined, setUnit: () => undefined, resetToNetWorth: null,
  });
  const control = markup(createElement(BudgetControl, { budget: budgetOf({ unit: "chaos", amount: 80 }, 40) }));
  assert.ok(control.includes('value="80"') && control.includes('aria-label="Chaos Orb"') && control.includes('aria-pressed="true"'));
  assert.match(textOf(control), /^Budget/);
  const unconverted = budgetOf({ unit: "div", amount: 80, unconverted: true }, null);
  assert.match(textOf(markup(createElement(BudgetControl, { budget: unconverted }))), /not converted \(no Chaos rate\): it now means 80 Divine/);
}

testBudgetControl();
testTierBoundaries();
testLowerBoundsAndUnpriced();
testWholeOrbsVsAverage();
testSwitchUnit();
testBudgetFit();
testGroupingOrder();
testBudget();
console.log("ALL PASS — craft cost: tier boundaries, lower bounds, price incomplete, budget fit, grouping order, Chaos/Divine conversion, net-worth default, budget field");
