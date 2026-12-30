/* Result lines that differ only in whether a mod keeps a wanted one out. Called by testCraftPlanPage;
 * no figure here comes from the market. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import { chosenStart } from "../components/craft/plan/answerModel";
import { bowsOf } from "../components/craft/plan/buyingModel";
import { aimedItem, askedText, contextOf } from "../components/craft/plan/docItemView";
import { BlockerKey, blockersShown } from "../components/craft/plan/follow/BlockerKey";
import { textsOf } from "../components/craft/plan/follow/walkText";
import type { DocStep, PlanDocument } from "../core/craft/engine/planDocument";
import { goalDocument, item, mod, planDocument, STEPS } from "./craftPlanFixture";
import { bothFit, choicesIn, testRealPlans } from "./testCraftPlanReal";

const tier = (text: string) => ({ modId: text, text, name: "x", level: 1, tier: null });
const BLOCKED = "Attack Speed, 14%+";
const suffix = (blocks: string | null, reading = "(8-10)% increased Attack Speed") => mod("unwanted suffix", "suffix", { wanted: false, blocks, options: blocks ? [tier(reading)] : [] });
const holding = (...mods: ReturnType<typeof suffix>[]) => item("rare", [mod("155-169% Physical Damage", "prefix"), ...mods]);
const PREFIX = mod("unwanted prefix", "prefix", { wanted: false });

/** A step whose two results differ only in what the unwanted suffix blocks. */
function blockedStep(): DocStep {
  const outcome = (stepId: string, after: ReturnType<typeof holding>) => ({ chance: 0.5, next: { stepId, label: "x", stop: null }, item: after });
  // each rule writes out its one item, which is when a line may name what a mod blocks
  const leads = ["step-2", "step-3"].map((stepId) => ({ chance: 0.5, when: `rare: ${stepId}`, next: { stepId, label: "x", stop: null } }));
  return { ...STEPS[0]!, item: holding(), outcomes: [outcome("step-2", holding(PREFIX, suffix(BLOCKED))), outcome("step-3", holding(PREFIX, suffix(null)))], leads };
}

const documentOf = (step: DocStep): PlanDocument => planDocument({ plan: { ...planDocument().plan!, steps: [step, STEPS[1]!, STEPS[2]!] } });

function testHarmlessModSaysSo(): void {
  const step = blockedStep();
  const doc = documentOf(step);
  const [blocks, harmless] = choicesIn(doc, step);
  assert.match(blocks!.now!, /1 unwanted suffix blocking Attack Speed 14%\+/);
  assert.match(harmless!.now!, /1 unwanted suffix blocking no wanted mod/);
  // no line names a blocking prefix, so the prefix has nothing to be told apart from
  assert.match(harmless!.now!, /1 unwanted prefix( ·|$)/);
  assert.deepEqual(bothFit([blocks!, harmless!]), []);
  assert.equal(bothFit([blocks!, { ...harmless!, now: harmless!.now!.replace(" blocking no wanted mod", ""), change: null }, { ...blocks!, change: null }]).length > 0, true);
}

function testBlockersAreNamed(): void {
  const step = blockedStep();
  const second = { ...step.outcomes[0]!, item: holding(suffix(BLOCKED, "(14-16)% increased Attack Speed")) };
  const doc = documentOf({ ...step, outcomes: [...step.outcomes, second] });
  const texts = choicesIn(doc, step).flatMap(textsOf);
  assert.deepEqual(blockersShown(doc, step.item, texts), [{ blocked: "Attack Speed 14%+", reads: ["(8-16)% increased Attack Speed"] }]);
  assert.match(textOf(markup(createElement(BlockerKey, { doc, held: step.item, texts }))), /\(8-16\)% increased Attack Speed blocks Attack Speed 14%\+/);
  assert.equal(markup(createElement(BlockerKey, { doc, held: step.item, texts: ["1 unwanted suffix"] })), "");
}

function testAskedAsTheWindowSaysIt(): void {
  const doc = goalDocument();
  const window = aimedItem(doc, contextOf(doc, chosenStart(doc)!))!.item.lines.map((l) => l.text);
  const single = doc.goal.results.find((r) => r.finished)!.needs.filter((n) => n.anyOf.length === 1);
  assert.ok(single.length > 0);
  for (const need of single) {
    const label = need.anyOf[0]!;
    assert.ok(window.includes(askedText(doc, label)), label);
    // the plan's name for a mod or its companion version adds a note after a comma
    assert.equal(askedText(doc, `${label}, or a companion's`), askedText(doc, label));
  }
  const plain = { craftCost: 10, finishedDps: { typical: 380, low: 324, high: 454 } };
  const buying = { decision: "not-measured" as const, text: "x", finishedDps: plain.finishedDps, craftCost: 11, same: null, floor: null, missing: [], stronger: null, plain };
  assert.equal(bowsOf({ ...doc, buying }, null).at(-1)!.name, "The bow these steps make");
}

export function testBlocking(): void {
  testHarmlessModSaysSo();
  testBlockersAreNamed();
  testAskedAsTheWindowSaysIt();
  const dir = process.env.CRAFT_PLANS_CHECK_DIR;
  if (dir) testRealPlans(dir);
}
