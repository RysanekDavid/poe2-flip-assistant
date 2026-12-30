/* Following the plan one card at a time: where every result leads, what a session has cost, the short
 * words for a result, finding an unlisted one, and what the card shows. Called by testCraftPlanPage. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import { contextOf, shoppingView } from "../components/craft/plan/docItemView";
import { stepList } from "../components/craft/plan/stepModel";
import { stepsHolding, wantedOf } from "../components/craft/plan/follow/modSearch";
import { destinationOf, replay, spent, walkSchema, type Walked, type WalkEvent } from "../components/craft/plan/follow/walkModel";
import { changeOf, choicesOf, holds, listed } from "../components/craft/plan/follow/walkText";
import { resultRows } from "../components/craft/plan/resultModel";
import type { PlanDocument } from "../core/craft/engine/planDocument";
import { withRanges } from "../core/craft/plans/readableNames";
import type { ServedPlan } from "../lib/craftPlanContract";
import { item, mod, planDocument, start } from "./craftPlanFixture";

const { FollowAlong } = require("../components/craft/plan/follow/FollowAlong") as typeof import("../components/craft/plan/follow/FollowAlong");
const { WalkCard } = require("../components/craft/plan/follow/WalkCard") as typeof import("../components/craft/plan/follow/WalkCard");

type Served = (over?: Partial<ServedPlan>) => ServedPlan;

const solvedOf = (doc: PlanDocument = planDocument()) => ({ doc, plan: doc.plan!, context: contextOf(doc, doc.starts[0]!) });
const result = (step: string, row: number): WalkEvent => ({ kind: "result", step, row });

/** Presses everything that can be pressed from the first card; each press must be taken and land. */
function testEveryPress(): void {
  const { plan, context } = solvedOf();
  const byId = new Map(plan.steps.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const ends = new Set<string>();
  const visit = (events: WalkEvent[]): void => {
    const here = replay(plan, context, events);
    assert.equal(here.events.length, events.length, JSON.stringify(events));
    ends.add(here.at.kind);
    if (here.at.kind !== "step" || seen.has(here.at.stepId)) return;
    seen.add(here.at.stepId);
    const step = byId.get(here.at.stepId)!;
    for (const [row] of resultRows(step, byId, context).entries()) visit([...events, result(step.id, row)]);
    for (const other of plan.steps) visit([...events, { kind: "found", step: step.id, to: other.id }]);
    visit([...events, { kind: "unlisted", step: step.id }]);
  };
  visit([]);
  assert.deepEqual([...ends].sort(), ["new-base", "no-step", "step", "stop"]);

  assert.deepEqual(destinationOf({ stepId: null, label: "Chaos Orb", stop: null }, byId), { kind: "no-step", move: "Chaos Orb" });
  assert.deepEqual(destinationOf({ stepId: "step-3", label: "sell it as it is", stop: null }, byId), { kind: "stop", stop: "sell", stepId: "step-3" });
  assert.deepEqual(destinationOf({ stepId: null, label: "new base", stop: "new-base" }, byId), { kind: "new-base", stop: "new-base", stepId: null });
  assert.deepEqual(destinationOf({ stepId: "step-2", label: "Perfect Exalted Orb", stop: null }, byId), { kind: "step", stepId: "step-2" });
}

function testSession(): void {
  const { plan, context } = solvedOf();
  const at = (...events: WalkEvent[]): Walked => replay(plan, context, events);
  assert.deepEqual([at().bases, at().uses, spent(at(), 4.8)], [0, 0, 0], "nothing is spent before the first use");

  const dropped = at(result("step-1", 0), result("step-2", 2));
  assert.equal(dropped.at.kind, "new-base");
  assert.deepEqual([dropped.bases, dropped.uses, dropped.trail.length], [1, 2, 2]);
  assert.equal(spent(dropped, 4.8), 0.4 + 2.1 + 4.8);
  assert.equal(spent(dropped, null), null, "a base without a price is not free");

  const again = at(result("step-1", 0), result("step-2", 2), { kind: "base" });
  assert.deepEqual([again.at, again.trail.length, again.bases, again.uses], [{ kind: "step", stepId: "step-1" }, 0, 1, 2]);
  const second = at(...again.events, result("step-1", 0));
  assert.equal(second.bases, 2);

  const stale = at(result("step-2", 0), result("step-1", 0));
  assert.deepEqual([stale.events, stale.at], [[], { kind: "step", stepId: "step-1" }], "a saved walk that does not fit is dropped");
  assert.equal(at(result("step-1", 0), result("step-2", 99)).events.length, 1);
  assert.equal(walkSchema.safeParse([{ kind: "result", step: "step-1", row: -1 }]).success, false);
}

function testShortWords(): void {
  const before = item("rare", [mod("Attack Speed, 14%+", "suffix"), mod("unwanted prefix", "prefix", { wanted: false })]);
  const after = item("rare", [mod("Attack Speed, 14%+", "suffix"), mod("155-169% Physical Damage", "prefix")]);
  assert.deepEqual(changeOf(before, after), { added: ["155-169% phys"], removed: ["unwanted prefix"] });
  assert.equal(listed(["unwanted prefix", "unwanted prefix"]), "2 × unwanted prefix");
  const twice = item("rare", [mod("a", "suffix", { wanted: false }), mod("b", "suffix", { wanted: false })]);
  assert.equal(holds(twice), "no wanted mod · 2 unwanted suffixes");
  const bone = item("rare", [mod("a", "suffix", { wanted: false, desecrated: true })]);
  const plain = item("rare", [mod("b", "suffix", { wanted: false })]);
  assert.deepEqual(changeOf(bone, plain), { added: ["unwanted suffix"], removed: ["unwanted desecrated suffix"] });

  const { plan, context } = solvedOf();
  const byId = new Map(plan.steps.map((s) => [s.id, s]));
  const step = byId.get("step-2")!;
  const choices = choicesOf(step, resultRows(step, byId, context));
  assert.deepEqual(choices.slice(0, 2).map((c) => c.change?.added), [["unwanted suffix"], ["Attack Speed 14%+"]]);
  assert.ok(choices.slice(0, 2).every((c) => c.words === null), "a full sentence only where two lines would read the same");
  const [, , dropped] = choices;
  assert.deepEqual([dropped!.change, dropped!.now?.includes("unwanted")], [null, false], "a shortened item tells nothing about unwanted mods");
  assert.ok(dropped!.words);
  assert.equal(replay(plan, context, [result("step-1", 0), result("step-2", 2)]).item, null);
  const twin = { ...step, outcomes: [step.outcomes[0]!, { ...step.outcomes[0]!, next: { stepId: "step-3", label: "x", stop: "sell" as const } }] };
  const same = choicesOf(twin, resultRows(twin, byId, context));
  assert.ok(same.every((c) => c.words !== null));
  const elsewhere = { chance: 1, when: "rare: flat Physical Damage", next: { stepId: "step-4", label: "sell it as it is", stop: "sell" as const } };
  const bare = { ...step, outcomes: [], leads: [elsewhere] };
  const [unshown] = choicesOf(bare, resultRows(bare, byId, context));
  assert.deepEqual([unshown!.change, unshown!.words], [null, null], "what the item holds says enough without the whole sentence");
  assert.ok(unshown!.now);
}

function testSearch(): void {
  const { doc, plan } = solvedOf();
  const wanted = wantedOf(doc, plan);
  const names = wanted.map((w) => w.name);
  assert.ok(names.includes("Attack Speed 14%+") && !names.includes("unwanted suffix"), names.join());
  const pick = (...picked: string[]) => stepsHolding(doc, plan, wanted.filter((w) => picked.includes(w.name)), new Set());
  const all = pick(...names).map((s) => s.id);
  assert.deepEqual(all, ["step-3"]);
  assert.equal(stepsHolding(doc, plan, wanted, new Set(["magic"])).length, 0, "the rarity of this step's results narrows it");
}

/** A tier cut is named by the rolls it stands for, wherever the document writes it. */
function testRanges(): void {
  const cut = "hybrid Physical Damage, 45%+ below the best tier";
  const options = [2, 3].map((tier) => ({ modId: `h${tier}`, text: `(${85 - tier * 10}-${94 - tier * 10})% increased Physical Damage\n+(${200 - tier * 25}-${224 - tier * 25}) to Accuracy Rating`, name: "x", level: 60, tier }));
  const bow = item("rare", [mod(cut, "prefix", { options })]);
  const doc = planDocument({ starts: [start("s", "bow", { item: bow })], plan: null, goal: { label: `bow with ${cut}`, wanted: [], results: [] } });
  const named = withRanges(doc);
  assert.equal(named.goal.label, "bow with hybrid Physical Damage, 55-74%");
  const [line] = shoppingView(named.starts[0]!.item, { base: "Warmonger Bow", itemClass: "Bows", ilvl: 81 }).item.lines;
  assert.equal(line!.text, "(55-74)% increased Physical Damage\n+(125-174) to Accuracy Rating");
}

function testCard(served: Served): void {
  const plan = served();
  const page = textOf(markup(createElement(FollowAlong, { plan, start: plan.document.starts[0]! })));
  assert.match(page, /This session: 0 bases, 0 uses, nothing spent/);
  assert.match(page, /13 div.*on average.*20 div.*is enough 8 times in 10/);
  assert.match(page, /Step 1: Greater Essence of Abrasion.*What did you get\?.*It isn't in this list.*Back/);

  const { plan: solved, context } = solvedOf();
  const card = (...events: WalkEvent[]): string =>
    textOf(markup(createElement(WalkCard, { plan, context, walked: replay(solved, context, events), numberOf: stepList(solved).numberOf, onMove: () => {}, onNewBase: () => {} })));
  assert.match(card(result("step-1", 0)), /Step 2: Perfect Exalted Orb.*\+ unwanted suffix.*Next: stop: /);
  assert.match(card(result("step-1", 0), result("step-2", 0)), /Stop: .*Start over with a new base/);
  assert.match(card(result("step-1", 0), result("step-2", 2)), /Give this one up.*Start over with a new base/);
  assert.match(card({ kind: "unlisted", step: "step-1" }), /The plan ends here.*does not follow the item past it.*Spend no more currency.*Start over with a new base/);
}

export function testWalk(served: Served): void {
  testEveryPress();
  testSession();
  testShortWords();
  testSearch();
  testRanges();
  testCard(served);
}
