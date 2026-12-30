/* Steps told in short, results worded the same, and names that no longer carry "#". Called by
 * testCraftPlanPage. No figure here comes from the market. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import { aimedItem, contextOf, itemView } from "../components/craft/plan/docItemView";
import { steplessShare } from "../components/craft/plan/figures";
import { stepsHolding, unwantedOn, wantedOf } from "../components/craft/plan/follow/modSearch";
import { replay } from "../components/craft/plan/follow/walkModel";
import { choicesOf, nameOf } from "../components/craft/plan/follow/walkText";
import { resultRows } from "../components/craft/plan/resultModel";
import { stepList } from "../components/craft/plan/stepModel";
import type { DocStep, PlanDocument } from "../core/craft/engine/planDocument";
import { goalDocument, item, mod, planDocument, STEPS } from "./craftPlanFixture";

type Lead = NonNullable<DocStep["leads"]>[number];

const lead = (chance: number, stepId: string, when: string, stop: Lead["next"]["stop"] = null): Lead => ({ chance, when, next: { stepId, label: "x", stop } });

const WHEN = "rare: 155-169% Physical Damage + unwanted suffix";

/** A held item whose unwanted suffix blocks a mod, which the game shows by one reading or another. */
const blocking = (reading: string) =>
  item("rare", [mod("155-169% Physical Damage", "prefix"), mod("unwanted suffix", "suffix", { wanted: false, blocks: "Attack Speed, 14%+", options: [{ modId: reading, text: reading, name: "x", level: 1, tier: null }] })]);

const short = (id: string, over: Partial<DocStep> = {}): DocStep => ({
  ...STEPS[1]!, id, brief: true, outcomes: [], otherOutcomes: 1, group: { rule: WHEN, items: 3, shownShare: 0.4 }, item: blocking("(14-16)% increased Attack Speed"),
  leads: [lead(1, "step-3", "rare: two unwanted suffixes", "sell")], otherLeads: 0, ...over,
});

/** A document whose first step leads into a step told in short. */
function briefDocument(): PlanDocument {
  const first: DocStep = { ...STEPS[0]!, leads: [lead(0.9, "brief-1", WHEN), lead(0.1, "step-3", "rare: done", "sell")], otherLeads: 0 };
  const base = planDocument();
  // the end covers several items, as most steps of a large plan do
  const end: DocStep = { ...STEPS[2]!, group: { rule: "x", items: 3, shownShare: 0.5 } };
  return planDocument({ plan: { ...base.plan!, steps: [first, short("brief-1"), end] } });
}

function testBriefStepIsWalked(): void {
  const doc = briefDocument();
  const context = contextOf(doc, doc.starts[0]!);
  const byId = new Map(doc.plan!.steps.map((s) => [s.id, s]));
  const at = replay(doc.plan!, context, [{ kind: "result", step: "step-1", row: 0 }]);
  assert.deepEqual(at.at, { kind: "step", stepId: "brief-1" });
  const step = byId.get("brief-1")!;
  const [choice] = choicesOf(step, resultRows(step, byId, context));
  assert.equal(choice!.words, "Rare item: two unwanted suffixes", "with no example of its own, the plan's sentence is shown");
  assert.equal(replay(doc.plan!, context, [...at.events, { kind: "result", step: "brief-1", row: 0 }]).at.kind, "stop");
  assert.ok(stepList(doc.plan!).numberOf.has("brief-1"));

  const wanted = wantedOf(doc, doc.plan!);
  const names = new Set(step.item.mods.flatMap((m) => (m.kind === "mod" && m.wanted ? [nameOf(m)] : [])));
  assert.ok(stepsHolding(doc, doc.plan!, wanted.filter((w) => names.has(w.name)), new Set(["rare"])).some((s) => s.id === "brief-1"));
  assert.deepEqual([unwantedOn(step), unwantedOn({ ...step, stop: "drop" })], [{ prefix: 0, suffix: 1 }, null]);
}

/** A borrowed item of a step that covers several would name mods the player may not hold. */
function testBorrowedItemIsNotNamed(): void {
  const doc = briefDocument();
  const context = contextOf(doc, doc.starts[0]!);
  const first = doc.plan!.steps[0]!;
  const byId = new Map(doc.plan!.steps.map((s) => [s.id, s]));
  const bare: DocStep = { ...first, outcomes: [] };
  const [choice] = choicesOf(bare, resultRows(bare, byId, context));
  assert.deepEqual([choice!.now, choice!.words], [null, "Rare item: 155-169% Physical Damage + unwanted suffix"]);
}

/** A step told in short shows no example, but what a rune step changes is always the same. */
function testBriefRuneStep(): void {
  const doc = briefDocument();
  const context = contextOf(doc, doc.starts[0]!);
  const step = short("brief-1", { action: { id: "socket.before-use", kind: "socket", label: "Greater Iron Rune in every free socket", cost: 0, materials: [] } });
  const byId = new Map([...doc.plan!.steps, step].map((s) => [s.id, s]));
  const [choice] = choicesOf(step, resultRows(step, byId, context));
  assert.deepEqual([choice!.change!.added, choice!.words], [["runes in the sockets"], null]);
}

/** Two results worded the same: told apart by what the unwanted mod reads, or else one line. */
function testSameWords(): void {
  const doc = planDocument();
  const context = contextOf(doc, doc.starts[0]!);
  const from: DocStep = { ...STEPS[0]!, outcomes: [], leads: [lead(0.6, "a", WHEN), lead(0.3, "b", WHEN), lead(0.1, "c", WHEN, "drop")], otherLeads: 0 };
  const rows = (b: DocStep) => resultRows(from, new Map([["a", short("a", { group: undefined })], ["b", b], ["c", short("c", { group: undefined, stop: "drop", action: null })]]), context);

  const told = rows(short("b", { group: undefined, item: blocking("(8-13)% increased Attack Speed\nwhile with a Companion") }));
  assert.deepEqual(told.map((r) => r.reads), ["(14-16)% increased Attack Speed", "(8-13)% increased Attack Speed / while with a Companion", "(14-16)% increased Attack Speed"]);
  const merged = rows(short("b", { group: undefined }));
  assert.deepEqual(merged.map((r) => [Math.round(r.chance * 10) / 10, r.next.stepId, r.reads]), [[0.9, "a", null], [0.1, "c", null]], "another end is not merged");
}

function testStepless(): void {
  const doc = briefDocument();
  const steps = doc.plan!.steps.map((s) => (s.id === "brief-1" ? { ...s, otherLeads: 0.5, noStep: 0.2, leads: [lead(0.5, "step-3", "x", "sell")] } : s));
  assert.ok(Math.abs(steplessShare({ ...doc.plan!, steps })! - 0.18) < 1e-6, "only what no step covers, not what is too rare to list");
}

/** Round 7 names carry no "#", and a name without a number of its own still gets its least tier. */
function testNamesWithoutHash(): void {
  const base = goalDocument();
  const tier = (n: number) => ({ modId: `f${n}`, text: `Adds (${30 - n * 10}-${35 - n * 10}) to (40-50) Fire Damage`, name: "x", level: 80, tier: n });
  const goal = { label: "x", wanted: [{ label: "flat Fire Damage", side: "prefix" as const, options: [tier(1), tier(2)] }], results: [{ label: "bow", finished: true, needs: [{ count: 1, anyOf: ["flat Fire Damage"] }] }] };
  const doc = { ...base, goal };
  const context = contextOf(doc, doc.starts[0]!);
  const [line] = aimedItem(doc, context)!.item.lines;
  assert.equal(line!.text, "flat Fire Damage, tier 2 or better");
  const unwanted = itemView(item("rare", [mod("unwanted prefix", "prefix", { wanted: false, options: [tier(1), tier(2)] })]), context);
  assert.doesNotMatch(unwanted.lines[0]!.text, /or better/, "nobody is asked for an unwanted mod");
}

/** The whole list draws with a brief step in it. */
function testList(): void {
  const { AllSituations } = require("../components/craft/plan/AllSituations") as typeof import("../components/craft/plan/AllSituations");
  const served = { document: briefDocument(), file: "x.json", whole: true, chaosPerDivine: null, exaltPerDivine: null, leagueStartMs: null, icons: {}, howTo: {}, links: {} };
  assert.match(textOf(markup(createElement(AllSituations, { plan: served }))), /Start at step 1/);
}

export function testBrief(): void {
  testBriefStepIsWalked();
  testBorrowedItemIsNotNamed();
  testBriefRuneStep();
  testSameWords();
  testStepless();
  testNamesWithoutHash();
  testList();
}
