/* Regressions from the page review: a step found by its own mods, one plan per goal and league,
 * figures that pass their own check, buying said first, Divine Orbs counted. Called by
 * testCraftPlanPage. No figure here comes from the market. */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import { config } from "../config/env";
import { TABS } from "../components/shell/tabRegistry";
import { contextOf } from "../components/craft/plan/docItemView";
import { stepsHolding, wantedOf } from "../components/craft/plan/follow/modSearch";
import { replay, spent, type WalkEvent } from "../components/craft/plan/follow/walkModel";
import { choicesOf, nameOf } from "../components/craft/plan/follow/walkText";
import { budgetText, limitText, money } from "../components/craft/plan/money";
import { resultRows } from "../components/craft/plan/resultModel";
import { pickForBudget } from "../components/craft/plan/startChoice";
import { stepList } from "../components/craft/plan/stepModel";
import type { DocStep, PlanDocument } from "../core/craft/engine/planDocument";
import { craftPlans } from "../core/craft/plans/servedPlans";
import { resolveBudget } from "../lib/craftBudget";
import { craftPlansFailureSchema, craftPlansResponseSchema, type ServedPlan } from "../lib/craftPlanContract";
import { FIXTURE_LEAGUE, FIXTURE_NOW, goalDocument, item, mod, planDocument, STEPS } from "./craftPlanFixture";

type Served = (over?: Partial<ServedPlan>) => ServedPlan;

/** Renders a component with some modules replaced, then puts the real ones back. */
function withStubs<T>(stubs: Record<string, Record<string, unknown>>, consumer: string, use: (module: T) => void): void {
  const ids = [...Object.keys(stubs), consumer].map((path) => require.resolve(path));
  const before = ids.map((id) => require.cache[id]);
  Object.entries(stubs).forEach(([path, exports]) => {
    const id = require.resolve(path);
    require.cache[id] = { id, filename: id, loaded: true, exports } as unknown as NodeJS.Module;
  });
  delete require.cache[require.resolve(consumer)];
  try {
    use(require(consumer) as T);
  } finally {
    ids.forEach((id, i) => (before[i] ? (require.cache[id] = before[i]) : delete require.cache[id]));
  }
}

const storage = (read: (key: string) => unknown): Record<string, unknown> => ({ usePersistedChoice: (key: string, _: unknown, fallback: unknown) => [read(key) ?? fallback, () => {}] });

const PAGE_STUBS = {
  "../components/shell/useTabRoute": { useTabRoute: () => ({ go: () => {} }) },
  "../components/shell/PanelLoading": { PanelLoading: () => null },
  "../components/craft/cost/useCraftBudget": {
    useCraftBudget: (chaosPerDivine: number | null) => ({ ...resolveBudget({ unit: "div" }, null, chaosPerDivine), chaosPerDivine, setAmount: () => {}, setUnit: () => {}, resetToNetWorth: null }),
  },
};

const BEST = "Adds # to # Physical Damage, best tier";
const NEXT = "Adds # to # Physical Damage, second or third tier";

/** Two mods that share a short name: each step must still be found from its own. */
function testSearchFindsEveryStep(): void {
  const base = planDocument();
  const held = (id: string, label: string): DocStep => ({ ...STEPS[1]!, id, item: item("rare", [mod(label, "prefix"), mod("Attack Speed, 14%+", "suffix")]) });
  const plan = { ...base.plan!, steps: [held("best", BEST), held("next", NEXT)] };
  const wanted = wantedOf(base, plan);
  for (const step of plan.steps) {
    const names = new Set(step.item.mods.flatMap((m) => (m.kind === "mod" && m.wanted ? [nameOf(m)] : [])));
    const found = stepsHolding(base, plan, wanted.filter((w) => names.has(w.name)), new Set([step.item.rarity]));
    assert.ok(found.some((s) => s.id === step.id), `${step.id} is not found by its own mods`);
  }
}

/** Every match is a button, however many there are. */
function testEveryMatchCanBeUsed(): void {
  const { Matches } = require("../components/craft/plan/follow/NotListed") as typeof import("../components/craft/plan/follow/NotListed");
  const steps = Array.from({ length: 9 }, (_, i) => ({ ...STEPS[1]!, id: `m${i}` }));
  const shown = markup(createElement(Matches, { steps, doc: planDocument(), onFound: () => {} }));
  assert.equal(shown.match(/<button/g)!.length, 9);
}

function testGoalHasNoSalePrice(served: Served): void {
  const { SaleNow } = require("../components/craft/plan/StepBody") as typeof import("../components/craft/plan/StepBody");
  const step: DocStep = { ...STEPS[0]!, sellNow: 0.02 };
  assert.equal(markup(createElement(SaleNow, { step, plan: served({ document: goalDocument() }) })), "");
  assert.match(textOf(markup(createElement(SaleNow, { step, plan: served() }))), /should sell for/);
  withStubs<typeof import("../components/craft/plan/PlanStepCard")>(PAGE_STUBS, "../components/craft/plan/PlanStepCard", ({ PlanStepCard }) => {
    const stop: DocStep = { ...STEPS[0]!, action: null, stop: "sell", sellNow: 3 };
    const card = (document: PlanDocument): string => {
      const plan = served({ document });
      return textOf(markup(createElement(PlanStepCard, { id: "c", n: 1, step: stop, plan, context: contextOf(document, document.starts[0]!), numberOf: new Map([[stop.id, 1]]), open: false, onToggle: () => {}, onJump: () => {} })));
    };
    assert.doesNotMatch(card(goalDocument()), /sells for/);
    assert.match(card(planDocument()), /sells for/);
  });
}

/** Two leagues and a dated copy: one card per goal and league, and the file picked is the one opened. */
function testOnePlanPerGoalAndLeague(served: Served, dir: string): void {
  const folder = join(dir, "leagues");
  mkdirSync(folder);
  const write = (file: string, over: Partial<PlanDocument>): void => writeFileSync(join(folder, file), JSON.stringify({ ...planDocument(), ...over }));
  write("here-old.json", { createdAt: "2026-12-28T10:00:00.000Z" });
  write("here-new.json", { createdAt: "2026-12-29T10:00:00.000Z" });
  write("there.json", { createdAt: "2026-12-29T09:00:00.000Z", league: "Another League" });
  assert.deepEqual(craftPlansResponseSchema.parse(craftPlans(folder, FIXTURE_NOW)).plans.map((p) => p.file), ["here-new.json", "there.json"]);

  const there = served({ file: "there.json", document: planDocument({ league: "Another League" }) });
  const data = { state: "ready" as const, currentLeague: FIXTURE_LEAGUE, plans: [served({ file: "here.json" }), there], broken: [] };
  withStubs<typeof import("../components/craft/plan/CraftPlanPage")>({ ...PAGE_STUBS, "../components/ui/usePersistedChoice": storage(() => "there.json") }, "../components/craft/plan/CraftPlanPage", ({ PlanScreen }) => {
    assert.match(textOf(markup(createElement(PlanScreen, { data, nowMs: FIXTURE_NOW }))), /This plan was priced in Another League/);
  });
}

/** A figure that says "enough" must be enough when typed back, and a limit must not exceed the real one. */
function testRounding(): void {
  assert.deepEqual([budgetText(12.04, null), limitText(10.69, null), money(10.69, null)], ["12.1 div", "10.6 div", "10.7 div"]);
  assert.deepEqual([budgetText(2.001, null), budgetText(0.571, null), limitText(0.579, null), budgetText(12, null)], ["2.1 div", "0.58 div", "0.57 div", "12 div"]);
  const doc = planDocument();
  const need = 12.04;
  const dear = { ...doc, starts: doc.starts.map((s) => (s.chosen ? { ...s, moneyNeeded: { mean: 9, eightInTen: need } } : { ...s, price: { ...s.price, value: 50 }, moneyNeeded: { mean: 60, eightInTen: 80 } })) };
  assert.equal(pickForBudget(dear, Number.parseFloat(budgetText(need, null)), null).kind, "best");
  const short = pickForBudget(dear, 12.03, null);
  assert.equal(short.kind, "none");
  assert.match(short.kind === "none" ? short.reason : "", /with 12 div.*needs 12\.1 div/, "the two figures never read the same");
}

function testBuyingLeadsTheBudget(served: Served): void {
  const base = goalDocument();
  const ask = { value: 14, low: 13, high: 15, from: [], beats: 0.75 };
  const document: PlanDocument = { ...base, buying: { decision: "buy", text: "x", finishedDps: { typical: 400, low: 350, high: 500 }, craftCost: 17.5, same: null, floor: null, missing: [], stronger: ask } };
  withStubs<typeof import("../components/craft/plan/BudgetPanel")>(PAGE_STUBS, "../components/craft/plan/BudgetPanel", ({ BudgetPanel }) => {
    for (const amount of [5, 17, 25]) {
      const budget = { ...resolveBudget({ unit: "div", amount }, null, 10), chaosPerDivine: 10, setAmount: () => {}, setUnit: () => {}, resetToNetWorth: null };
      const shown = textOf(markup(createElement(BudgetPanel, { plan: served({ document }), budget })));
      assert.match(shown, /Buy instead of crafting.*crafting anyway.*(Best for this money|None)/, String(amount));
    }
  });
}

/** A plan whose sale stop asks for a Divine Orb. */
function rerolling(): PlanDocument {
  const doc = planDocument();
  const rollAgain = { text: "x", material: { id: "divine", label: "Divine Orb", qty: 1, price: 1 }, used: 0.1, rules: [{ when: [], below: 480, chance: 1, used: 1 }] };
  const steps = doc.plan!.steps.map((s) => (s.stop === "sell" ? { ...s, rollAgain } : s));
  return { ...doc, plan: { ...doc.plan!, steps } };
}

function testDivineOrbs(served: Served): void {
  const document = rerolling();
  const plan = document.plan!;
  const context = contextOf(document, document.starts[0]!);
  const to: WalkEvent[] = [{ kind: "result", step: "step-1", row: 0 }, { kind: "result", step: "step-2", row: 0 }];
  const stop = replay(plan, context, to);
  assert.ok(stop.at.kind === "stop" && stop.at.stepId);
  const orb: WalkEvent = { kind: "orb", step: stop.at.stepId };
  const twice = replay(plan, context, [...to, orb, orb]);
  assert.deepEqual([twice.orbs, twice.uses - stop.uses, spent(twice, 5)! - spent(stop, 5)!], [2, 2, 2]);
  assert.equal(replay(plan, context, [...to, orb, { kind: "base" }]).orbs, 0, "counted per bow");
  assert.equal(replay(plan, context, [orb]).events.length, 0, "no orb before the stop that asks for it");

  const { WalkCard } = require("../components/craft/plan/follow/WalkCard") as typeof import("../components/craft/plan/follow/WalkCard");
  const card = textOf(markup(createElement(WalkCard, { plan: served({ document }), context, walked: twice, numberOf: stepList(plan).numberOf, onMove: () => {}, onNewBase: () => {} })));
  assert.match(card, /I used one Divine Orb Used on this bow: 2\./);
}

function testRestartIsExplained(served: Served): void {
  const plan = served();
  let asked = "";
  const stale = { createdAt: "2026-01-01T00:00:00.000Z", events: [{ kind: "base" }] };
  const stubs = { "../components/ui/usePersistedChoice": storage((key) => ((asked = key), key.includes("|") ? stale : undefined)) };
  withStubs<typeof import("../components/craft/plan/follow/FollowAlong")>(stubs, "../components/craft/plan/follow/FollowAlong", ({ FollowAlong, resumed }) => {
    const shown = textOf(markup(createElement(FollowAlong, { plan, start: plan.document.starts[0]! })));
    assert.match(shown, /worked out again since you last followed it.*This session: 0 bases/);
    assert.deepEqual(resumed({ createdAt: "a", events: [] }, "b"), { events: [], restarted: false });
  });
  assert.equal(asked, `craft-walk:${plan.document.mode}|${plan.document.league}|${plan.document.title}`, "one entry per plan, written over by the next");
}

/** Production has nothing configured: neither a failed call nor the tab may promise a plan. */
async function testNothingConfigured(): Promise<void> {
  const tool = TABS.flatMap((t) => t.tools ?? []).find((t) => t.id === "planner")!;
  assert.match(tool.hint, /when this server has any/);
  const failed = (configured: boolean): string => {
    const answer = { data: null, error: "the server answered 500", configured, retry: () => {} };
    const stubs = { ...PAGE_STUBS, "../components/craft/plan/usePlans": { usePlans: () => answer, usePlanDetail: () => answer } };
    let shown = "";
    withStubs<typeof import("../components/craft/plan/CraftPlanPage")>(stubs, "../components/craft/plan/CraftPlanPage", ({ CraftPlanPage }) => {
      shown = textOf(markup(createElement(CraftPlanPage)));
    });
    return shown;
  };
  assert.match(failed(true), /could not be loaded: the server answered 500\..*Try again/);
  assert.doesNotMatch(failed(true), /planner is off/, "a configured server has not turned it off");
  assert.match(failed(false), /Try again.*The planner is off/);

  const headers = require.resolve("next/headers");
  const { signSession } = require("../auth/auth") as typeof import("../auth/auth");
  const cookie = signSession(1);
  require.cache[headers] = { id: headers, filename: headers, loaded: true, exports: { cookies: async () => ({ get: () => ({ value: cookie }) }) } } as unknown as NodeJS.Module;
  delete require.cache[require.resolve("../app/api/craft/plans/route")];
  const { GET } = require("../app/api/craft/plans/route") as typeof import("../app/api/craft/plans/route");
  const settings = config as { craftPlansDir: string };
  const before = settings.craftPlansDir;
  settings.craftPlansDir = "";
  try {
    const response = await GET(new Request("http://test/api/craft/plans"));
    assert.equal(response.status, 200);
    assert.equal(craftPlansResponseSchema.parse(await response.json()).state, "not-configured");
    // a name no folder can have makes the listing itself fail
    settings.craftPlansDir = "bad\0folder";
    const failure = await GET(new Request("http://test/api/craft/plans"));
    assert.equal(failure.status, 500);
    assert.equal(craftPlansFailureSchema.parse(await failure.json()).configured, true);
  } finally {
    settings.craftPlansDir = before;
  }
}

/** The engine's placeholders never reach a sentence, and a reveal order says which item it is for. */
function testWording(served: Served): void {
  const { HowSure } = require("../components/craft/plan/HowSure") as typeof import("../components/craft/plan/HowSure");
  const said = "It comes closest on this item: rare: #% increased Attack Speed + Adds # to # Cold Damage [crafted].";
  const document = planDocument({ assumptions: [said], leftOut: [said], notes: [], remarks: [{ about: "note", audience: "player", text: said }] });
  const sure = textOf(markup(createElement(HowSure, { plan: served({ document }), nowMs: FIXTURE_NOW })));
  assert.doesNotMatch(sure, /#|\[|rare: /);
  assert.match(sure, /rare item: increased Attack Speed \+ Cold Damage \(crafted\)/);

  const { Choices } = require("../components/craft/plan/StepResults") as typeof import("../components/craft/plan/StepResults");
  const step: DocStep = { ...STEPS[1]!, choose: [{ mod: mod("Attack Speed, 14%+", "suffix"), keep: true }] as DocStep["choose"], group: { rule: "x", items: 3, shownShare: 0.5 } };
  assert.match(textOf(markup(createElement(Choices, { step }))), /This order is for the example item shown here/);
}

/** One line for several results names each of them in what the item then holds, too. */
function testAlternativesNow(): void {
  const doc = planDocument();
  const before = item("normal", []);
  const next = { stepId: "step-2", label: "x", stop: null };
  const outcomes = ["Fire", "Cold"].map((element) => ({ chance: 0.5, item: item("magic", [mod(`Adds # to # ${element} Damage`, "prefix")]), next }));
  const step: DocStep = { ...STEPS[0]!, item: before, outcomes, leads: undefined };
  const rows = resultRows(step, new Map(doc.plan!.steps.map((s) => [s.id, s])), contextOf(doc, doc.starts[0]!));
  const [choice] = choicesOf(step, rows.slice(0, 1));
  assert.deepEqual([choice!.change!.added, choice!.now], [["Fire Damage or Cold Damage"], "Fire Damage or Cold Damage"]);
}

export async function testReview(served: Served, dir: string): Promise<void> {
  testSearchFindsEveryStep();
  testEveryMatchCanBeUsed();
  testGoalHasNoSalePrice(served);
  testOnePlanPerGoalAndLeague(served, dir);
  testRounding();
  testBuyingLeadsTheBudget(served);
  testDivineOrbs(served);
  testRestartIsExplained(served);
  testWording(served);
  testAlternativesNow();
  await testNothingConfigured();
}
