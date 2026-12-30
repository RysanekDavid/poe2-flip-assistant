/* What the figures on the Craft plan page are about: which share is of sold bows and which of bases,
 * what is already after the sale cut, what the plan has no step for, and whose order ranks starts. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import type { ServedPlan } from "../lib/craftPlanContract";
import { answerOf } from "../components/craft/plan/answerModel";
import { baseShares, missingNext } from "../components/craft/plan/figures";
import { recipeOf } from "../components/craft/plan/recipeModel";
import { saferStart } from "../components/craft/plan/riskModel";
import { pickForBudget, whyNot } from "../components/craft/plan/startChoice";
import { shownOutcome, stepList } from "../components/craft/plan/stepModel";
import { goalDocument, item, mod, planDocument, start, STEPS } from "./craftPlanFixture";

const { PlanAnswer } = require("../components/craft/plan/PlanAnswer") as typeof import("../components/craft/plan/PlanAnswer");
const { PlanSteps } = require("../components/craft/plan/PlanSteps") as typeof import("../components/craft/plan/PlanSteps");
const { StartComparison } = require("../components/craft/plan/StartComparison") as typeof import("../components/craft/plan/StartComparison");
const { HowSure } = require("../components/craft/plan/HowSure") as typeof import("../components/craft/plan/HowSure");

type Served = (over?: Partial<ServedPlan>) => ServedPlan;

const text = (element: Parameters<typeof markup>[0]): string => textOf(markup(element));

/** The walks count only the base that was sold, so a share of them is never a share of tries. */
function testShares(served: Served, nowMs: number): void {
  const plan = served();
  const steps = text(createElement(PlanSteps, { plan }));
  assert.match(steps, /36% of sold bows/);
  assert.doesNotMatch(steps, /of tries/);
  const sure = text(createElement(HowSure, { plan, nowMs }));
  assert.match(sure, /of what happens to the sold bows/);
  assert.doesNotMatch(sure, /simulated tries/);

  assert.equal(baseShares(plan.document.starts[0]!), null, "without the engine's count no share per base is made up");
  const doc = planDocument();
  doc.starts[0]!.basesEnd = { finished: 0.2, soldUnfinished: 0.36, dropped: 0.44 };
  const answer = text(createElement(PlanAnswer, { plan: served({ document: doc }), nowMs }));
  assert.match(answer, /About 44% of bases are dropped for nothing/);
  assert.match(answer, /Bases that end usable 20% Bases sold unfinished 36% Bases dropped 44%/);
  assert.match(answer, /About 20% of bases end this well/);
  assert.match(answer, /An unfinished bow that still sells/);
}

/** `sale` and `sellNow` are after the sale share: they are what you get, not what sellers ask. */
function testSaleWording(served: Served, nowMs: number): void {
  const answer = text(createElement(PlanAnswer, { plan: served(), nowMs }));
  assert.match(answer, /Should sell for about 35 div/);
  assert.match(answer, /Sale figures count on 80% of the ask/);
  assert.doesNotMatch(answer, /Sellers ask about/);
  assert.match(text(createElement(PlanSteps, { plan: served() })), /sells for about 35 div/);
}

/** A result with no step is said to be missing, and a lucky one is not the route. */
function testMissingSteps(): void {
  const steps = structuredClone(STEPS);
  steps[1]!.outcomes = [
    { chance: 0.86, item: steps[1]!.item, next: { stepId: null, label: "Chaos Orb", stop: null } },
    { chance: 0.14, item: steps[1]!.outcomes[1]!.item, next: steps[1]!.outcomes[1]!.next },
  ];
  const route = stepList({ ...planDocument().plan!, steps }).route;
  assert.deepEqual(route.map((s) => s.step.id), ["step-1", "step-2"], "the route stops where the plan has no way on");
  assert.equal(recipeOf(route, "sell"), "Greater Essence of Abrasion → Perfect Exalted Orb → then mostly Chaos Orb: this plan has no step for it yet");
  assert.deepEqual(missingNext(steps[1]!), { share: 0.86, labels: ["Chaos Orb"] });

  const lucky = structuredClone(STEPS);
  lucky[1]!.outcomes[0]!.next = { stepId: null, label: "take a new base", stop: "new-base" };
  lucky[1]!.outcomes[1]!.chance = 0.03;
  lucky[1]!.outcomes.splice(2, 1);
  const short = stepList({ ...planDocument().plan!, steps: lucky }).route;
  assert.equal(short.length, 2, "a 3% result is luck, not a route");
  assert.equal(shownOutcome(lucky[1]!), 0, "nor what the step opens on");
  assert.match(recipeOf(short, "sell"), /then it depends on the roll$/);
}

/** A goal plan's order weighs time as well as money, so a cheaper start can rank below. */
function testGoalOrder(served: Served): void {
  const doc = goalDocument();
  const cheaper = { ...doc.starts[0]!, id: "white-82", label: "white Warmonger Bow, item level 82", chosen: false, net: -9, moneyNeeded: { mean: 9.5, eightInTen: 15 } };
  const two = { ...doc, starts: [doc.starts[0]!, cheaper] };
  assert.equal(whyNot(cheaper, two.starts[0]!, "goal", 200), "cheaper, but takes longer");
  const pick = pickForBudget(two, 100, 200);
  assert.ok(pick.kind === "best" && pick.start.id === "white-81", "the plan's order, not the price alone");
  const table = text(createElement(StartComparison, { plan: served({ document: two }), budgetDiv: null }));
  assert.ok(table.indexOf("item level 81") < table.indexOf("item level 82"), table);
}

/** Only the first orb differing leaves the purchase settled. */
function testCloseCalls(): void {
  const doc = planDocument();
  const chosen = doc.starts[0]!;
  const call = (from: string, first: string) => answerOf({ ...doc, closeCalls: [{ id: "c", label: "floor", start: from, first, turns: null }] }, 200);
  const orbOnly = call(chosen.label, "Greater Orb of Transmutation");
  assert.doesNotMatch(orbOnly.headline, /Close call/);
  assert.notEqual(orbOnly.tone, "close");
  assert.match(orbOnly.detail!, /What to buy is settled\. The first orb is a close call: .*Greater Orb of Transmutation beats Greater Essence of Abrasion/);
  assert.match(call("white Warmonger Bow, item level 82", "Orb of Transmutation").headline, /^Close call: buy a magic/);
}

/** A start that loses on far fewer first sales is pointed out next to the plan's. */
function testSaferStart(served: Served, nowMs: number): void {
  const doc = planDocument();
  const risky = { ...doc.starts[0]!, noProfitChance: 0.77, net: 0.72 };
  const safe = start("obliterator-pp4", "magic Obliterator Bow with 120%+ physical, item level 81", { base: "Obliterator Bow", noProfitChance: 0.31, net: 0.36, basesPerSale: 2.2 });
  const two = planDocument({ starts: [risky, safe] });
  assert.equal(saferStart(two, two.starts[0]!)?.id, "obliterator-pp4");
  assert.equal(saferStart(planDocument({ starts: [risky, { ...safe, noProfitChance: 0.7 }] }), risky), null, "a little safer is not worth pointing out");
  const plan = served({ document: two });
  assert.match(text(createElement(PlanAnswer, { plan, nowMs })), /Safer: the magic Obliterator Bow .* loses on 31% of first sales, for \+0\.36 div a base/);
  assert.match(text(createElement(StartComparison, { plan, budgetDiv: null })), /first sale loses 77%.*first sale loses 31%/);
}

/** An item already owned is not bought, and the money figure that ends at giving up is not shown. */
function testOwned(served: Served, nowMs: number): void {
  const own = start("owned", "the item you own", { owned: true, chosen: true, item: item("magic", [mod("Attack Speed, 14%+", "suffix")]), net: 2, moneyNeeded: { mean: 0.4, eightInTen: 0.7 } });
  const base = planDocument();
  const doc = planDocument({ starts: [own], plan: { ...base.plan!, startId: "owned" } });
  assert.equal(answerOf(doc, 200).headline, "Craft on the item you own.");
  const answer = text(createElement(PlanAnswer, { plan: served({ document: doc }), nowMs }));
  assert.match(answer, /Your item/);
  assert.match(answer, /Money to bring .* not known/);
  assert.match(answer, /Gain over selling it now .*\+2 div/);
  assert.doesNotMatch(answer, /your the|What to buy|enough 8 times|first sales lose|Trade site/i);
}

export function testFigures(served: Served, nowMs: number): void {
  testShares(served, nowMs);
  testSaleWording(served, nowMs);
  testMissingSteps();
  testGoalOrder(served);
  testCloseCalls();
  testSaferStart(served, nowMs);
  testOwned(served, nowMs);
}
