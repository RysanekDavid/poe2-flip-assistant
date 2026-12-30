/* Option names, ties, time beside money, results found by search only and the cheaper start. Called by
 * testCraftPlanPage; no figure here comes from the market. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import { adviceOf, bowsOf, unaskedText, type Buying } from "../components/craft/plan/buyingModel";
import { aimedItem, askedText, contextOf } from "../components/craft/plan/docItemView";
import { unlistedText } from "../components/craft/plan/figures";
import { cheaperStartText } from "../components/craft/plan/goalModel";
import { changeOf, shortMod } from "../components/craft/plan/follow/walkText";
import type { DocStep, PlanDocument } from "../core/craft/engine/planDocument";
import { goalDocument, item, mod, planDocument, start, STEPS } from "./craftPlanFixture";

const { Choices } = require("../components/craft/plan/StepResults") as typeof import("../components/craft/plan/StepResults");

const option = (name: string, worth: number, keep = true) => ({ name, mod: mod("unwanted suffix", "suffix", { wanted: false }), worth, keep });

function testOptionsByName(): void {
  const choose = [option("plain Attack Speed", -1), option("Attack Speed, also for Companions", -1), option('unwanted suffix that blocks "plain Attack Speed"', -3, false)];
  const step: DocStep = { ...STEPS[1]!, choose, group: { rule: "x", items: 3, shownShare: 0.5 } };
  const shown = textOf(markup(createElement(Choices, { step })));
  assert.match(shown, /take the one higher on the list.*plain Attack Speed Attack Speed, also for Companions/);
  assert.match(shown, /when the best offered is: unwanted suffix that blocks .*the highest on the whole list, these included/);
  assert.doesNotMatch(shown, /example item/, "the order holds for every item of the step");
  const untied = textOf(markup(createElement(Choices, { step: { ...step, choose: [choose[0]!] } })));
  assert.doesNotMatch(untied, /higher on the list/);
}

const need = (anyOf: string[]) => ({ count: 1, anyOf });
const roll = (modId: string, text: string, name: string, tier: number | null) => ({ modId, text, name, level: 1, tier });

/** A goal whose classes the engine names apart: "plain", "other tiers" and the companion version. */
function namedGoal(): PlanDocument {
  const base = goalDocument();
  const wanted = [
    { label: "135%+ Physical Damage, other tiers", side: "prefix" as const, options: [] },
    { label: "135%+ Physical Damage, best tier", side: "prefix" as const, options: [] },
    { label: "plain Attack Speed", side: "suffix" as const, options: [roll("as", "(17-19)% increased Attack Speed", "of Acclaim", 1)] },
    { label: "Attack Speed, also for Companions", side: "suffix" as const, options: [roll("am", "(12-18)% increased Attack Speed\nCompanions have (12-18)% increased Attack Speed", "of Amanamu", null)] },
  ];
  const results = [{ label: "bow", finished: true, needs: [need([wanted[0]!.label, wanted[1]!.label]), need([wanted[2]!.label, wanted[3]!.label])] }];
  return { ...base, goal: { ...base.goal, wanted, results } };
}

function testNamedApartReadAsOne(): void {
  const doc = namedGoal();
  const lines = aimedItem(doc, contextOf(doc, doc.starts[0]!))!.item.lines.map((l) => l.text);
  assert.deepEqual(lines, ["135%+ Physical Damage", "17%+ increased Attack Speed"]);
  assert.equal(askedText(doc, "Attack Speed, 17%+ or Amanamu's"), "17%+ increased Attack Speed (or Amanamu's 12-18% version)");
  assert.equal(askedText(doc, "135%+ Physical Damage"), "135%+ Physical Damage");
  const stronger = { value: 14, low: 13, high: 15, from: [], beats: 0.75, notAsked: ["Attack Speed, 17%+ or Amanamu's"] };
  const buying: Buying = { decision: "not-measured", text: "x", finishedDps: { typical: 400, low: 350, high: 500 }, craftCost: 11, same: null, floor: null, missing: [], stronger };
  assert.match(unaskedText({ ...doc, buying }, null)!, /did not ask for: 17%\+ increased Attack Speed \(or Amanamu's 12-18% version\)\./);
  assert.equal(shortMod("135%+ Physical Damage, other tiers"), "135%+ phys");
  const lich = item("rare", [mod("unwanted lich suffix", "suffix", { wanted: false, desecrated: true })]);
  assert.deepEqual(changeOf(item("rare", []), lich).added, ["unwanted lich suffix"]);
}

/** Money and time as the elemental plan states them. */
function testTimeBesideMoney(): void {
  const effort = { craftCost: 10.8, craftSeconds: 1884, craftWithTime: 13.4, worthPaying: 13.3 };
  const buying: Buying = { decision: "not-measured", text: "x", finishedDps: { typical: 171, low: 142, high: 209 }, ...effort, buySeconds: 60, same: null, floor: null, missing: [], stronger: null };
  const base = goalDocument();
  const doc: PlanDocument = { ...base, buying, plan: { ...base.plan!, timePricePerHour: 5 }, verdict: { ...base.verdict, breakEven: { of: "x", value: 13.34 } } };
  const [bow] = bowsOf(doc, null);
  assert.deepEqual([bow!.cost, bow!.together], ["10.8 div and 31 minutes to craft", "13.4 div with your time at 5 div an hour"]);
  assert.match(adviceOf(doc, null)!.text, /Craft only if buying one costs more than 13\.3 div\./);
  const two = bowsOf({ ...doc, buying: { ...buying, plain: { ...effort, worthPaying: 9.9, finishedDps: buying.finishedDps } } }, null);
  assert.match(two[0]!.limit!, /costs more than 9\.9 div to buy\. The 1 minute buying takes is counted\./);
  const bought = adviceOf({ ...doc, buying: { ...buying, decision: "buy", stronger: { value: 12, low: 11, high: 13, from: [], beats: 0.8 } } }, null)!.text;
  assert.match(bought, /asked at 12 div, and crafting yours takes 10\.8 div and 31 minutes, 13\.4 div with your time at 5 div an hour, on average\./);
}

function testUnlistedIsACount(): void {
  const base = goalDocument();
  const often = (unlistedPerItem: number | undefined): string | null => unlistedText({ ...base, plan: { ...base.plan!, unlistedPerItem } });
  assert.match(often(0.1516)!, /can still have a step: search by its mods\. This happens about 0\.15 times on average on the way to one finished bow\./);
  assert.match(often(0.002)!, /less than 0\.01 times/);
  assert.match(often(1.4)!, /about 1\.40 times/);
  assert.deepEqual([often(0), often(undefined)], [null, null]);
  assert.doesNotMatch(often(0.1516)!, /chance|%/);
  assert.equal(unlistedText(planDocument()), null);
}

function testCheaperStart(): void {
  const base = goalDocument();
  const [chosen] = base.starts;
  const white = start("white", "white Warmonger Bow, item level 81", { net: -8.4, secondsPerItem: 5596, moneyNeeded: { mean: 8.4, eightInTen: 12 } });
  const dearer = start("dear", "magic bow", { net: -30, secondsPerItem: 100 });
  const doc = { ...base, starts: [{ ...chosen!, net: -10.7, secondsPerItem: 128, misses: { sold: 0, ask: 0, afterMisses: 0 } as never }, white, dearer] };
  assert.equal(
    cheaperStartText(doc, null),
    "Short of currency? Starting from a white Warmonger Bow, item level 81 takes about 8.4 div (12 div is enough 8 times in 10) and 1.6 hours, against about 10.7 div and 2 minutes for this plan. The steps here are not for that start.",
  );
  assert.equal(cheaperStartText({ ...doc, starts: [doc.starts[0]!, dearer] }, null), null);
  assert.equal(cheaperStartText({ ...doc, mode: "sell" }, null), null);
}

export function testRound8(): void {
  testOptionsByName();
  testNamedApartReadAsOne();
  testTimeBesideMoney();
  testUnlistedIsACount();
  testCheaperStart();
}
