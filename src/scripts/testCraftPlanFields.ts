/* The engine's newer plan fields on the Craft plan page: what a step applies to and where one use
 * leads, what to click, guessed prices that change nothing, and remarks meant for players only. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import type { DocStep } from "../core/craft/engine/planDocument";
import type { ServedPlan } from "../lib/craftPlanContract";
import { answerOf } from "../components/craft/plan/answerModel";
import { assumedUsed } from "../components/craft/plan/assumedModel";
import { steplessShare } from "../components/craft/plan/figures";
import { reliesOnResale } from "../components/craft/plan/goalModel";
import { instructionsOf } from "../components/craft/plan/howToModel";
import { ruleText } from "../components/craft/plan/plainNames";
import { recipeOf } from "../components/craft/plan/recipeModel";
import { firstRow, resultRows } from "../components/craft/plan/resultModel";
import { stepList } from "../components/craft/plan/stepModel";
import { goalDocument, guessedDocument, item, mod, planDocument, STEPS } from "./craftPlanFixture";

const { PlanAnswer } = require("../components/craft/plan/PlanAnswer") as typeof import("../components/craft/plan/PlanAnswer");
const { PlanSteps } = require("../components/craft/plan/PlanSteps") as typeof import("../components/craft/plan/PlanSteps");
const { HowSure } = require("../components/craft/plan/HowSure") as typeof import("../components/craft/plan/HowSure");
const { Results } = require("../components/craft/plan/StepResults") as typeof import("../components/craft/plan/StepResults");
const { ShoppingList } = require("../components/craft/plan/ShoppingList") as typeof import("../components/craft/plan/ShoppingList");

type Served = (over?: Partial<ServedPlan>) => ServedPlan;

const text = (element: Parameters<typeof markup>[0]): string => textOf(markup(element));
const CONTEXT = { base: "Warmonger Bow", itemClass: "Bows", ilvl: 81 };

/** The sale plan's steps with a rule each and the leads of one use. */
function followed(): DocStep[] {
  const steps = structuredClone(STEPS);
  const rule = (words: string) => ({ rule: words, items: 3, shownShare: 0.5 });
  steps[0]!.group = rule("Magic item with exactly these wanted mods: one of (Adds # to # Fire Damage, Adds # to # Cold Damage)");
  steps[0]!.leads = [{ chance: 1, when: "Rare with no wanted mod", next: steps[0]!.outcomes[0]!.next }];
  steps[1]!.group = rule("Rare with no wanted mod; one unwanted suffix");
  steps[1]!.reachedPerBase = 0.8;
  steps[1]!.leads = [
    { chance: 0.5, when: "Rare with no wanted mod; one unwanted suffix", next: { stepId: "step-2", label: "Perfect Exalted Orb", stop: null } },
    { chance: 0.3, when: "Rare with exactly these wanted mods: Attack Speed [crafted]", next: steps[1]!.outcomes[1]!.next },
    { chance: 0.15, when: "Rare with two unwanted suffixes", next: { stepId: null, label: "Chaos Orb", stop: null } },
  ];
  steps[1]!.otherLeads = 0.05;
  return steps;
}

function withSteps(steps: DocStep[]) {
  const base = planDocument();
  return planDocument({ plan: { ...base.plan!, steps } });
}

function testLeads(served: Served): void {
  assert.equal(ruleText("Rare with exactly these wanted mods: one of (Adds # to # Fire Damage) and #% increased Critical Hit Chance [crafted]"), "Rare with only these wanted mods: one of (Fire Damage) and increased Critical Hit Chance (crafted)");
  assert.equal(ruleText("rare: unwanted prefix + Adds # to # Cold Damage"), "Rare item: unwanted prefix + Cold Damage");

  const steps = followed();
  const byId = new Map(steps.map((s) => [s.id, s]));
  const rows = resultRows(steps[1]!, byId, CONTEXT);
  assert.deepEqual(rows.map((r) => r.words), ["It still fits this step", "Rare with only these wanted mods: Attack Speed (crafted)", "Rare with two unwanted suffixes"]);
  assert.equal(rows[2]!.item, null, "no item is shown for a result nothing describes");
  assert.equal(rows[1]!.item, steps[1]!.outcomes[1]!.item);
  assert.equal(firstRow(steps[1]!, rows), 1, "the view opens on the result the route takes");

  const screen = text(createElement(PlanSteps, { plan: served({ document: withSteps(steps) }) }));
  assert.match(screen, /Start at step 1\. After each use, find the line that matches your item/);
  // 15% without a step and 5% too rare, reached once per time the step repeats
  assert.match(screen, /About 2 in 5 bases reach a situation this plan has no step for/);
  assert.match(screen, /80% of bases/);
  assert.match(screen, /Magic item with only these wanted mods: one of \(Fire Damage, Cold Damage\)/);
  assert.match(screen, /You are here when/);
  const drop = { chance: 0.5, when: "Rare with two unwanted suffixes", next: { stepId: null, label: "drop it", stop: "drop" as const } };
  const dropped = [{ ...drop, words: drop.when, item: null, exact: false, when: drop.when, single: false, reads: null }];
  const list = text(createElement(Results, { step: steps[1]!, rows: dropped, mode: "sell", numberOf: new Map(), picked: 0, onPick: () => {}, onJump: () => {} }));
  assert.match(list, /Drop it, take a new base → back to step 1/);
}

function testStepless(): void {
  const plan = withSteps(followed()).plan!;
  assert.ok(Math.abs(steplessShare(plan)! - 0.4) < 0.001, String(steplessShare(plan)));
  assert.equal(steplessShare(planDocument().plan!), null, "a document without leads gives no figure");
}

function testHowTo(): void {
  const howTo = {
    orb: { omen: false, directions: "Right click this item then left click a rare item to apply it." },
    omen: { omen: true, directions: "Right click this item in your inventory to set it to be active." },
  };
  const use = (kind: "exalt" | "mark" | "reveal", materials: Array<{ id: string; label: string }>) => ({
    id: kind, kind, label: kind, cost: 1, materials: materials.map((m) => ({ ...m, qty: 1, price: 1 })),
  });
  const exalt = { ...STEPS[1]!, action: use("exalt", [{ id: "orb", label: "Exalted Orb" }, { id: "omen", label: "Omen of Greater Exaltation" }]) };
  const said = (step: typeof exalt) => instructionsOf(step, howTo, CONTEXT).map((l) => l.text);
  const lines = said(exalt);
  assert.match(lines[0]!, /^Turn on first: Omen of Greater Exaltation\. Right-click an omen .*used up when it triggers/, "an omen goes on before the orb");
  assert.match(lines[1]!, /^Exalted Orb: Right click/);

  const marked = item("rare", [...STEPS[1]!.item.mods.filter((m) => m.label !== "unwanted suffix")]);
  const mark = { ...STEPS[1]!, action: use("mark", [{ id: "sanguine-iron", label: "Sanguine Iron" }]), outcomes: [{ ...STEPS[1]!.outcomes[0]!, item: marked }] };
  const marks = said(mark);
  assert.equal(marks[0], "Use Sanguine Iron on a weapon or quiver and choose which mod to replace with the mark. You choose what goes, not what you get back.");
  assert.deepEqual(marks.slice(1), [
    "Replace this one: Unwanted suffix.",
    "The new mod is at least modifier level 35.",
    "Put every mark on before you reforge: an item with a fractured mod can't be marked again.",
  ]);

  const reveal = { ...STEPS[1]!, action: { ...use("reveal", []), reroll: { chance: 0.59, materials: [{ id: "echo", label: "Omen of Abyssal Echoes", qty: 1, price: 2 }] } } };
  const [echo, take] = instructionsOf(reveal, howTo, CONTEXT);
  assert.match(echo!.text, /^Before you click Reveal, right-click Omen of Abyssal Echoes .*reroll the three options once.*59% of reveals.*may also be used up without one/);
  assert.equal(take!.text, "Reveal the hidden mod at the Well of Souls and pick one of the three offered.");
  assert.match(take!.where!, /Act 2.*Atlas.*first Abyss/);
  const [reforge] = instructionsOf({ ...STEPS[1]!, action: { ...use("reveal", []), kind: "reforge" as const } }, howTo, CONTEXT);
  assert.match(reforge!.text, /^Reforge the item at Varric's Reforging Bench\. .*can never be removed or changed\.$/);
  assert.match(reforge!.where!, /Clearfell Encampment.*Forged in Blood.*hideout/);
}

function testTurningPrice(served: Served, nowMs: number): void {
  const at = (turns: NonNullable<ReturnType<typeof planDocument>["turningPrices"]>[number]["turns"]) => {
    const doc = guessedDocument(2);
    return { ...doc, turningPrices: [{ id: "sanguine-iron", label: "Sanguine Iron", assumed: 0.8, from: 0, to: 8, turns }] };
  };
  const calm = at([]);
  const answer = text(createElement(PlanAnswer, { plan: served({ document: calm }), nowMs }));
  assert.match(answer, /Sanguine Iron has no market price; the plan uses 0\.8 div\. The advice is the same at any price from nothing to 8 div/);
  assert.doesNotMatch(answer, /Price is a guess/);
  assert.doesNotMatch(recipeOf(stepList(calm.plan!).route, "sell", assumedUsed(calm)), /guess/);

  const turns = at([{ price: 2, side: "above", inRange: false, changes: ["first-action"], start: "s", first: "Chaos Orb", turns: null }]);
  const warned = text(createElement(PlanAnswer, { plan: served({ document: turns }), nowMs }));
  assert.match(warned, /Price is a guess: Sanguine Iron \(0\.8 div\)\. Sanguine Iron: At 2 div or more: start with Chaos Orb\./);
}

/** Developer remarks quote shares of players, so none of their words may reach the page. */
function testRemarks(served: Served, nowMs: number): void {
  const secret = "A made-up remark quoting 999% of imaginary bows.";
  const doc = planDocument({
    notes: [secret],
    assumptions: ["Developer wording."],
    leftOut: [],
    remarks: [
      { about: "note", audience: "developer", text: secret },
      { about: "note", audience: "player", text: "Everything is built around the physical mod." },
      { about: "assumption", audience: "developer", text: "Developer wording." },
      { about: "assumption", audience: "player", text: "Items sell for 80% of the ask." },
    ],
  });
  const sure = text(createElement(HowSure, { plan: served({ document: doc }), nowMs }));
  assert.match(sure, /Notes from the plan \(1\) Everything is built around/);
  assert.match(sure, /Assumed Items sell for 80% of the ask/);
  assert.doesNotMatch(sure, /imaginary|999%|Developer wording/);
}

function testCloseCauses(): void {
  const doc = planDocument();
  const call = (changes: Array<"start" | "first-action" | "verdict">) =>
    answerOf({ ...doc, closeCalls: [{ id: "c", label: "floor", start: "other", first: "Greater Orb", turns: null, cause: "rule", changes }] }, 200);
  assert.match(call(["first-action"]).detail!, /first orb is a close call: if a game rule nobody has proven works the other way, Greater Orb beats/);
  assert.match(call(["start"]).headline, /^Close call/);
}

function testEngineFigures(served: Served, nowMs: number): void {
  const doc = goalDocument(-4, 11.5);
  doc.starts[0]!.misses = { saleShare: 0.8, bring: 0.002, seconds: 1, leaves: 4 };
  doc.starts[0]!.materials = [{ id: "perfect-exalted-orb", label: "Perfect Exalted Orb", used: 28.3, cost: 1.3, assumed: false }];
  assert.equal(reliesOnResale(doc), false, "a cost that states the misses apart does not count on them");
  const list = text(createElement(ShoppingList, { plan: served({ document: doc }) }));
  assert.match(list, /What to have ready .* about 28 bases.*Perfect Exalted Orb about 28 · 1\.3 div · from trades/);

  const owned = goalDocument();
  Object.assign(owned.starts[0]!, { owned: true, ownItem: { givenUp: 0.7, untilFinished: 9 } });
  assert.match(text(createElement(PlanAnswer, { plan: served({ document: owned }), nowMs })), /Money still needed .* 9 div on average · yours is given up 70% of the time/);

  const sale = planDocument();
  sale.plan!.ends[1]!.ask = 44;
  assert.match(text(createElement(PlanAnswer, { plan: served({ document: sale }), nowMs })), /Should sell for about 35 div \(sellers ask about 44 div\)/);
}

export function testFields(served: Served, nowMs: number): void {
  testLeads(served);
  testStepless();
  testHowTo();
  testTurningPrice(served, nowMs);
  testRemarks(served, nowMs);
  testCloseCauses();
  testEngineFigures(served, nowMs);
}
