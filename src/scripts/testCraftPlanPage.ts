/* The Craft plan page (temp DB via runWithTestEnv): the folder reader and the route, the answer's
 * wording per verdict, unknown prices, the budget choice and what the screen renders. */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import { config, SHIPPED_PLANS_DIR } from "../config/env";
import { BROKEN_REASON, MAX_PLAN_BYTES, MAX_PLAN_FILES, readPlanFolder } from "../core/craft/plans/planFolder";
import { forPlayers } from "../core/craft/plans/playerText";
import type { PlanDocument } from "../core/craft/engine/planDocument";
import { craftPlan, craftPlans } from "../core/craft/plans/servedPlans";
import { craftPlansResponseSchema, servedPlanSchema, type ServedPlan } from "../lib/craftPlanContract";
import { baseLinks } from "../core/craft/plans/planLinks";
import { answerOf } from "../components/craft/plan/answerModel";
import { assumedUsed } from "../components/craft/plan/assumedModel";
import { duration, reliesOnResale } from "../components/craft/plan/goalModel";
import { plainName } from "../components/craft/plan/plainNames";
import { basesFor, riskOf } from "../components/craft/plan/riskModel";
import { planAge } from "../components/craft/plan/ageModel";
import { boughtFloor } from "../components/craft/plan/boughtFloor";
import { aimedItem, contextOf, itemView, shoppingView } from "../components/craft/plan/docItemView";
import { recipeOf } from "../components/craft/plan/recipeModel";
import { about, money, percent, signedMoney } from "../components/craft/plan/money";
import { pickForBudget, fitOf, whyNot } from "../components/craft/plan/startChoice";
import { hopedOutcome, itemSummary, stepList } from "../components/craft/plan/stepModel";
import { testChoice } from "./testCraftPlanChoice";
import { testFields } from "./testCraftPlanFields";
import { testFigures } from "./testCraftPlanFigures";
import { testBlocking } from "./testCraftPlanBlocking";
import { testBrief } from "./testCraftPlanBrief";
import { testReview } from "./testCraftPlanReview";
import { testRound8 } from "./testCraftPlanRound8";
import { testBlockedWording } from "./testCraftPlanBlockedWording";
import { testWalk } from "./testCraftPlanWalk";
import { FIXTURE_LEAGUE, FIXTURE_NOW, goalDocument, guessedDocument, item, mod, planDocument, price, start, STEPS } from "./craftPlanFixture";

const { PlanAnswer } = require("../components/craft/plan/PlanAnswer") as typeof import("../components/craft/plan/PlanAnswer");
const { StartComparison } = require("../components/craft/plan/StartComparison") as typeof import("../components/craft/plan/StartComparison");
// the budget hook reaches the app shell and its web font, which plain Node cannot load
const budgetHook = require.resolve("../components/craft/cost/useCraftBudget");
require.cache[budgetHook] = { id: budgetHook, filename: budgetHook, loaded: true, exports: {} } as unknown as NodeJS.Module;
const { PlanView } = require("../components/craft/plan/PlanView") as typeof import("../components/craft/plan/PlanView");
const { HowSure } = require("../components/craft/plan/HowSure") as typeof import("../components/craft/plan/HowSure");
const { Results } = require("../components/craft/plan/StepResults") as typeof import("../components/craft/plan/StepResults");
const { changeText, resultRows } = require("../components/craft/plan/resultModel") as typeof import("../components/craft/plan/resultModel");

const HOUR = 3_600_000;
const served = (over: Partial<ServedPlan> = {}): ServedPlan => ({ document: planDocument(), chaosPerDivine: 10, exaltPerDivine: 200, leagueStartMs: null, icons: {}, howTo: {}, links: {}, file: "bow.json", whole: true, ...over });

/** The shipped plans are packed; one that is damaged or unpacks past the limit is named, not thrown. */
function testPacked(dir: string, good: PlanDocument): void {
  const packed = mkdtempSync(join(dir, "packed-"));
  writeFileSync(join(packed, "bow.json.gz"), gzipSync(JSON.stringify(good)));
  writeFileSync(join(packed, "cut.json.gz"), gzipSync(JSON.stringify(good)).subarray(0, 200));
  writeFileSync(join(packed, "bomb.json.gz"), gzipSync(Buffer.alloc(MAX_PLAN_BYTES + 1, " ")));
  const read = readPlanFolder(packed);
  assert.deepEqual([read.files, read.plans[0]], [["bow.json.gz"], good]);
  assert.deepEqual(read.broken.map((b) => b.file).sort(), ["bomb.json.gz", "cut.json.gz"]);
  rmSync(packed, { recursive: true, force: true });
}

/** What ships must show: every plan whole, and none of the engine's own notes in the repository. */
function testShipped(): void {
  const shipped = readPlanFolder(SHIPPED_PLANS_DIR);
  assert.deepEqual([shipped.state, shipped.broken], ["ready", []]);
  assert.ok(shipped.plans.length > 0, "the planner is on");
  for (const doc of shipped.plans) {
    assert.deepEqual(doc, forPlayers(doc), `${doc.title}: only text for players`);
    assert.doesNotMatch(JSON.stringify(doc), /"weights?":/, `${doc.title}: no modifier weights`);
  }
}

function testFolder(dir: string): void {
  assert.equal(readPlanFolder("").state, "not-configured");
  assert.equal(readPlanFolder(join(dir, "nothing-here")).state, "no-folder");
  assert.deepEqual(readPlanFolder(dir), { state: "ready", plans: [], files: [], broken: [] });

  const good = planDocument();
  const older = planDocument({ id: "bow-old", title: "Another bow", createdAt: "2026-12-28T11:00:00.000Z" });
  writeFileSync(join(dir, "a-old.json"), JSON.stringify(older));
  writeFileSync(join(dir, "b-new.json"), JSON.stringify(good));
  writeFileSync(join(dir, "not-json.json"), "{ half a fi");
  writeFileSync(join(dir, "other-version.json"), JSON.stringify({ ...good, schemaVersion: 2 }));
  const lost = structuredClone(good);
  lost.plan!.steps[0]!.outcomes[0]!.next.stepId = "step-99";
  writeFileSync(join(dir, "lost-step.json"), JSON.stringify(lost));
  writeFileSync(join(dir, "notes.txt"), "not a plan");

  const read = readPlanFolder(dir);
  assert.deepEqual(read.plans.map((p) => p.id), ["bow-sell", "bow-old"], "newest first");
  assert.deepEqual(read.files, ["b-new.json", "a-old.json"], "each with its own file");
  assert.deepEqual(read.broken.map((b) => b.file).sort(), ["lost-step.json", "not-json.json", "other-version.json"]);
  // the detail can name server paths, so a user only gets a fixed reason
  assert.ok(read.broken.every((b) => b.reason === BROKEN_REASON.invalid), JSON.stringify(read.broken));
  assert.equal(readPlanFolder(dir).plans[0], read.plans[0], "an unchanged file is not parsed again");
  writeFileSync(join(dir, "b-new.json"), JSON.stringify({ ...good, title: "Changed" }));
  assert.equal(readPlanFolder(dir).plans[0]!.title, "Changed", "a changed one is");
  writeFileSync(join(dir, "b-new.json"), JSON.stringify(good));
  testPacked(dir, good);

  const body = craftPlansResponseSchema.parse(craftPlans(dir, FIXTURE_NOW));
  assert.equal(body.plans.length, 2);
  assert.deepEqual(body.plans.map((plan) => [plan.file, plan.whole, plan.document.plan!.steps.length, plan.icons]), [["b-new.json", false, 1, {}], ["a-old.json", false, 1, {}]], "the list is light");
  const whole = craftPlan(dir, "b-new.json", FIXTURE_NOW)!;
  assert.deepEqual([whole.whole, whole.document.plan!.steps.length], [true, good.plan!.steps.length]);
  assert.ok(whole.icons["perfect-exalted-orb"], "material art comes from the entity catalog");
  assert.equal(craftPlan(dir, "../b-new.json"), null, "only a name the folder itself lists");
  // the source of the odds and the engine's notes can name people; neither leaves the server
  assert.deepEqual([whole.document.odds.source, whole.document.notes], ["community table", []]);
  assert.equal(body.plans[0]!.chaosPerDivine, null, "no rate is invented for a league without prices");
  assert.deepEqual(body.plans[0]!.document.leftOut, ["No price, so never used: Serle's Triumph, Sovereign Iron.", "A high-level mod."]);
}

function testFileCap(dir: string): void {
  const many = mkdtempSync(join(dir, "many-"));
  for (let i = 0; i < MAX_PLAN_FILES + 3; i++) writeFileSync(join(many, `p${i}.json`), JSON.stringify(planDocument({ id: `p${i}` })));
  const read = readPlanFolder(many);
  assert.equal(read.plans.length, MAX_PLAN_FILES);
  assert.deepEqual(read.broken, [{ file: "3 more files", reason: BROKEN_REASON.overLimit }]);
  rmSync(many, { recursive: true, force: true });
}

/** The route reads cookies through next/headers, which only works inside a request: stand in for it. */
async function testRoute(): Promise<void> {
  let cookie: string | undefined;
  const headers = require.resolve("next/headers");
  require.cache[headers] = { id: headers, filename: headers, loaded: true, exports: { cookies: async () => ({ get: () => (cookie ? { value: cookie } : undefined) }) } } as unknown as NodeJS.Module;
  const { GET } = require("../app/api/craft/plans/route") as typeof import("../app/api/craft/plans/route");
  const { signSession } = require("../auth/auth") as typeof import("../auth/auth");
  const ask = (query = ""): Promise<Response> => GET(new Request(`http://test/api/craft/plans${query}`));

  assert.equal((await ask()).status, 401, "no session, no plan");
  assert.equal((await ask("?plan=bow.json")).status, 401);
  cookie = signSession(1);
  rmSync(config.craftPlansDir, { recursive: true, force: true });
  const missing = craftPlansResponseSchema.parse(await (await ask()).json());
  assert.equal(missing.state, "no-folder");
  mkdirSync(config.craftPlansDir, { recursive: true });
  writeFileSync(join(config.craftPlansDir, "bow.json"), JSON.stringify(planDocument()));
  try {
    const one = servedPlanSchema.parse(await (await ask("?plan=bow.json")).json());
    assert.deepEqual([one.whole, one.document.id], [true, "bow-sell"]);
    assert.equal((await ask("?plan=other.json")).status, 404);
    const response = await ask();
    assert.equal(response.status, 200);
    const body = craftPlansResponseSchema.parse(await response.json());
    assert.deepEqual([body.state, body.plans.map((p) => p.document.id), body.broken], ["ready", ["bow-sell"], []]);
  } finally {
    rmSync(config.craftPlansDir, { recursive: true, force: true });
  }
}

function testMoney(): void {
  assert.equal(money(null, 200), "unknown");
  assert.equal(money(0, 200), "nothing");
  assert.equal(money(0.57, 200), "0.57 div");
  assert.equal(money(0.01, 200), "2 ex");
  assert.equal(money(0.01, null), "0.01 div");
  assert.equal(money(0.0055, null), "under 0.01 div");
  assert.equal(signedMoney(-0.0055, null), "under −0.01 div");
  assert.equal(money(0.0027, 300), "0.8 ex");
  assert.deepEqual([about(3, null), about(0.005, null), about(null, null)], ["about 3 div", "under 0.01 div", "unknown"]);
  assert.equal(signedMoney(-1.4, 200), "−1.4 div");
  assert.equal(signedMoney(null, 200), "unknown");
  assert.equal(percent(0.001), "under 1%");
}

function testWording(): void {
  const head = (over: Parameters<typeof planDocument>[0]): string => answerOf(planDocument(over), 200).headline;
  const verdict = (kind: "buy" | "skip" | "sell-as-is" | "unknown", extra = {}) => ({ kind, text: "x", missing: [], unchecked: [], breakEven: null, ...extra });
  assert.equal(head({}), "Buy a magic Warmonger Bow with 155%+ physical, item level 81, about 4.8 div.");
  assert.match(head({ verdict: verdict("buy") }), /^Buy it finished/);
  assert.match(head({ verdict: verdict("skip") }), /^Skip this craft/);
  assert.match(head({ verdict: verdict("sell-as-is") }), /^Don't craft this one/);
  const close = answerOf(planDocument({ closeCalls: [{ id: "half", label: "odds halved", start: "another", first: "x", turns: null }] }), 200);
  assert.equal(close.tone, "close");
  assert.match(close.headline, /^Close call: buy a magic Warmonger Bow/);
  assert.match(head({ verdict: verdict("skip"), closeCalls: [{ id: "h", label: "l", start: "s", first: "f", turns: null }] }), /^Close call: skip this craft/);

  const unknown = answerOf(planDocument({ verdict: verdict("unknown", { missing: ["what the finished item sells for"], breakEven: { of: "the finished item", value: 20 } }), plan: null }), 200);
  assert.match(unknown.headline, /^No answer yet: nobody knows what the finished item sells for\./);
  assert.match(unknown.detail!, /sells above 20 div/);
}

function testBudget(): void {
  const doc = planDocument();
  const unpriced = doc.starts.find((s) => s.id === "obliterator-pp1")!;
  assert.equal(fitOf(unpriced, 1000), "unknown", "an unknown price is never read as free");
  assert.match(whyNot(unpriced, doc.starts[0]!, "sell", 200), /no price/);

  const rich = pickForBudget(doc, 100, 200);
  assert.ok(rich.kind === "best" && rich.start.id === "warmonger-pp2" && rich.hasSteps);
  const small = pickForBudget(doc, 5, 200);
  assert.ok(small.kind === "best" && small.start.id === "warmonger-pp4" && !small.hasSteps, "the cheaper start, without steps");
  const tight = pickForBudget(doc, 1, 200);
  assert.ok(tight.kind === "none" && /None is safe with 1 div.*needs 3\.5 div/.test(tight.reason), JSON.stringify(tight));
  const broke = pickForBudget(doc, 0.01, 200);
  assert.ok(broke.kind === "none" && /None fits 2 ex/.test(broke.reason), JSON.stringify(broke));
  const losing = pickForBudget(planDocument({ starts: [start("x", "white Warmonger Bow", { net: -1 })], plan: null }), 100, 200);
  assert.ok(losing.kind === "none" && /makes money/.test(losing.reason));
  assert.match(whyNot(doc.starts[1]!, doc.starts[0]!, "sell", 200), /^loses 1\.2 div per base$/);
  assert.match(whyNot(doc.starts[2]!, doc.starts[0]!, "sell", 200), /^6\.2 div less per base$/);
}

function testSteps(): void {
  const list = stepList(planDocument().plan!);
  assert.deepEqual(list.route.map((s) => s.step.id), ["step-1", "step-2", "step-3"]);
  assert.deepEqual(list.branches, []);
  assert.deepEqual(list.rare.map((s) => s.step.id), ["step-4"]);
  assert.equal(list.numberOf.get("step-4"), 4);
  assert.equal(hopedOutcome(STEPS[1]!), 1, "the hit, not the likelier miss");
  const jackpot = structuredClone(STEPS[1]!);
  jackpot.outcomes[1]!.chance = 0.1;
  assert.equal(hopedOutcome(jackpot), 0, "a route does not count on a rare result");
  const mostlyRestarts = structuredClone(STEPS[1]!);
  mostlyRestarts.outcomes[0]!.next = { stepId: null, label: "take a new base", stop: "new-base" };
  mostlyRestarts.outcomes[1]!.chance = 0.19;
  assert.equal(hopedOutcome(mostlyRestarts), 1, "the route follows progress, not the likelier restart");
  assert.equal(itemSummary(STEPS[1]!.item), "155-169% phys · flat phys · 1 unwanted");
  const context = { base: "Warmonger Bow", itemClass: "Bows", ilvl: 81 };
  assert.equal(changeText(STEPS[1]!, STEPS[1]!.outcomes[1]!, context), "+ Attack Speed, 14%+");

  const filler = item("magic", [mod("Attack Speed, 14%+", "suffix"), mod("unwanted suffix", "suffix", { wanted: false })]);
  const shopping = shoppingView(filler, context);
  assert.deepEqual([shopping.item.lines.map((l) => l.text), shopping.note, shopping.item.open], [["Attack Speed, 14%+"], "Other mods don't matter", null]);
  assert.equal(itemView(filler, context).lines.length, 2, "a step still shows the exact item");
  const aimed = aimedItem(planDocument({ plan: null }), context)!;
  assert.equal(aimed.sale, null);
  assert.ok(aimed.item.lines.every((l) => l.target), "without a finished end the goal is drawn");
}

function testFloor(): void {
  const doc = planDocument();
  const [chosen] = doc.starts;
  assert.deepEqual(boughtFloor(doc), { label: "155-169% Physical Damage", min: 160 });
  const line = shoppingView(chosen!.item, contextOf(doc, chosen!)).item.lines[0]!;
  assert.equal(line.text, "160%+ increased Physical Damage", "one number, the one searched for");
  assert.match(line.hint!, /rolls 155-169%/);
  assert.equal(itemSummary(chosen!.item, boughtFloor(doc)), "160%+ phys · 1 unwanted");
  // a document that does not say what was searched for keeps the tier's range: no number is made up
  const silent = planDocument({ starts: [start("s", "magic bow", { chosen: true, item: item("magic", STEPS[0]!.item.mods) })], plan: null });
  assert.equal(boughtFloor(silent), null);
  assert.equal(shoppingView(silent.starts[0]!.item, contextOf(silent, silent.starts[0]!)).item.lines[0]!.text, "(155-169)% increased Physical Damage");
}

function testRecipe(): void {
  const route = (steps: typeof STEPS) => stepList({ ...planDocument().plan!, steps }).route;
  assert.equal(recipeOf(route(STEPS), "sell"), "Greater Essence of Abrasion → Perfect Exalted Orb → sell");
  const close = structuredClone(STEPS);
  close[1]!.alternatives = [{ id: "sell", label: "sell it as it is", worse: 0.1 }];
  assert.equal(recipeOf(route(close), "sell"), "Greater Essence of Abrasion → sell, or one more chance with Perfect Exalted Orb");
  close[1]!.alternatives[0]!.worse = 2;
  assert.doesNotMatch(recipeOf(route(close), "sell"), /or one more/, "selling that loses much is not offered");
}

function testRisk(): void {
  const doc = planDocument();
  const [chosen] = doc.starts;
  const at = (noProfitChance: number | undefined, net = 0.7) => riskOf(doc, { ...chosen!, noProfitChance, net })!;
  assert.equal(at(0.768).text, "Most first sales lose money: about 3 in 4. The profit comes from the occasional good bow.");
  assert.equal(at(0.768).tone, "bad");
  assert.doesNotMatch(at(0.768, -1).text, /profit/, "a start that loses money has no profit to explain");
  assert.match(at(0.5).text, /^About half of first sales lose money/);
  assert.equal(at(0.31).text, "About 1 in 3 first sales lose money.");
  assert.equal(at(0.1).text, "Few first sales lose money: about 1 in 10.");
  assert.equal(at(0.01).text, "First sales rarely lose money.");
  assert.equal(at(1).text, "Every first sale loses money.");
  assert.equal(at(undefined).tone, "unknown");
  assert.equal(riskOf(goalDocument(), goalDocument().starts[0]!), null, "a goal plan sells nothing");
  // 13 div up to a sale over 1.8 bases is 7.2 div a base
  assert.match(basesFor(doc, chosen!, 30, 200)!, /^30 div is about 4 bases .* Reaching the first sale takes 1\.8\.$/);
  assert.equal(basesFor(doc, { ...chosen!, basesPerSale: undefined }, 30, 200), null);
}

function testGuessedPrice(): void {
  const doc = guessedDocument();
  const assumed = assumedUsed(doc);
  assert.deepEqual(assumed.map((a) => a.id), ["sanguine-iron"]);
  assert.deepEqual(assumedUsed(planDocument()), []);
  assert.equal(recipeOf(stepList(doc.plan!).route, "sell", assumed), "Greater Essence of Abrasion → sell, or one more chance with Sanguine Iron (price is a guess)");
  assert.equal(recipeOf(stepList(guessedDocument(2).plan!).route, "sell", assumed), "Greater Essence of Abrasion → Sanguine Iron (price is a guess) → sell");
  const answer = textOf(markup(createElement(PlanAnswer, { plan: served({ document: doc }), nowMs: FIXTURE_NOW })));
  assert.match(answer, /Price is a guess: Sanguine Iron \(0\.8 div\)/);
}

function testGoal(): void {
  const doc = goalDocument();
  assert.equal(reliesOnResale(doc), false);
  assert.equal(reliesOnResale(goalDocument(-4, 11.5)), true);
  assert.deepEqual([duration(2000), duration(40), duration(9000)], ["33 minutes", "1 minute", "2.5 hours"]);
  assert.equal(plainName("Adds # to # Fire Damage"), "Adds Fire Damage");
  assert.equal(plainName("+#% to Critical Damage Bonus"), "Critical Damage Bonus");
  assert.equal(plainName("#% increased Attack Speed / Companions have #% increased Attack Speed"), "Increased Attack Speed");

  const answer = textOf(markup(createElement(PlanAnswer, { plan: served({ document: doc }), nowMs: FIXTURE_NOW })));
  assert.match(answer, /Then craft it: about 11\.2 div and 33 minutes of your time on average\./);
  assert.match(answer, /Cost to get the item.*11\.2 div on average.*Time it takes.*about 33 minutes about 28 bases/);
  assert.match(answer, /One of: Adds Fire Damage, Adds Cold Damage, tier 2 or better.*Another one of those.*Increased Attack Speed/);
  assert.doesNotMatch(answer, /profit|first sale|#|Worth paying/i);

  const refused = textOf(markup(createElement(PlanView, { plan: served({ document: goalDocument(-4, 11.5) }), currentLeague: FIXTURE_LEAGUE, nowMs: FIXTURE_NOW })));
  assert.match(refused, /This plan is not shown/);
  assert.doesNotMatch(refused, /What to buy|Steps/);

  const noted = served({ document: planDocument({ notes: ["The 110% band is priced a little high.", "tier 2+: a | b"] }) });
  const sure = textOf(markup(createElement(HowSure, { plan: noted, nowMs: FIXTURE_NOW })));
  assert.doesNotMatch(sure, /Notes from the plan|110% band/, "notes nobody marked for players stay off the screen");
}

/** A reveal lists what to take; its names are the plan's, made readable. */
function testChoices(): void {
  const choose = [
    { mod: mod("#% increased Attack Speed", "suffix"), item: STEPS[1]!.item, worth: 12, keep: true },
    { mod: mod("x", "suffix", { wanted: false, blocks: "Adds # to # Fire Damage" }), item: STEPS[1]!.item, worth: 2, keep: false },
  ];
  const action = { id: "reveal", kind: "reveal" as const, label: "Reveal", cost: 1.3, materials: [] };
  const step = { ...STEPS[1]!, action, choose };
  const context = { base: "Warmonger Bow", itemClass: "Bows", ilvl: 81 };
  const rows = resultRows(step, new Map(), context);
  const shown = textOf(markup(createElement(Results, { step, rows, mode: "sell", numberOf: new Map(), picked: 0, onPick: () => {}, onJump: () => {} })));
  assert.match(shown, /right-click Omen of Abyssal Echoes in your inventory to make it active\. It lets you reroll the three options once\./);
  assert.match(shown, /take the highest on this list Increased Attack Speed/);
  assert.match(shown, /Reroll instead.*an unwanted suffix that blocks Adds Fire Damage/);
}

function testLinks(): void {
  const links = baseLinks(planDocument());
  const link = decodeURIComponent(links["warmonger-pp2"]!);
  assert.ok(link.includes(`/search/poe2/${FIXTURE_LEAGUE}?q=`), link);
  assert.match(link, /"type":"Warmonger Bow"/);
  assert.match(link, /explicit\.stat_1509134228.*"min":160/);
  assert.ok(links["warmonger-white-82"], "a white base is searched by type and level");
  const silent = planDocument({ starts: [start("s", "magic bow", { item: item("magic", STEPS[0]!.item.mods) })], plan: null });
  assert.deepEqual(baseLinks(silent), {}, "no minimum, no search that would ask for less than the plan");
}

function testAge(): void {
  const doc = planDocument();
  assert.equal(planAge(doc, FIXTURE_NOW, null).stale, false);
  const later = planAge(doc, FIXTURE_NOW + 4 * HOUR, null);
  assert.equal(later.stale, true, "currency prices pass their limit first");
  assert.equal(later.oldestMs, 5 * HOUR);
  assert.equal(planAge(doc, FIXTURE_NOW + 4 * HOUR, FIXTURE_NOW - 30 * 24 * HOUR).stale, false, "a settled league allows older prices");
}

function testScreen(): void {
  const text = (element: Parameters<typeof markup>[0]): string => textOf(markup(element));
  const answer = text(createElement(PlanAnswer, { plan: served(), nowMs: FIXTURE_NOW }));
  assert.match(answer, /Buy a magic Warmonger Bow with 155%\+ physical/);
  assert.match(answer, /sellers ask, not what buyers paid/);
  assert.match(answer, /What to buy.*What to aim for/);
  assert.match(answer, /20 div.*enough 8 times in 10.*13 div on average/);
  assert.match(answer, /\+8\.7 div.*First sale, on average \+9 div First sale, 8 in 10 −6 div to \+22 div/);
  assert.match(answer, /Most first sales lose money: about 3 in 4\. The profit comes from the occasional good bow\./);
  assert.doesNotMatch(answer, /per hour|players|worn/i);

  const doc = planDocument({ starts: [start("a", "magic Warmonger Bow with 170%+ physical", { price: price(null), net: null, perHour: null, result: null, moneyNeeded: null, chosen: true })], plan: null });
  const unknown = text(createElement(StartComparison, { plan: served({ document: doc }), budgetDiv: 5 }));
  assert.match(unknown, /base unknown.*to bring unknown.*per base unknown/);
  assert.doesNotMatch(unknown, /\b0 div|nothing/, "unknown is never zero");

  const compared = text(createElement(StartComparison, { plan: served(), budgetDiv: null }));
  assert.match(compared, /155%\+.*120%\+.*170%\+.*1 start loses money/, "most profit per base first, unknown after it");
  assert.doesNotMatch(compared, /White, item level 82/, "a losing start is one click away");

  const sure = text(createElement(HowSure, { plan: served(), nowMs: FIXTURE_NOW }));
  for (const share of ["100%", "80%", "60%", "40%"]) assert.ok(sure.includes(`at ${share} of ask`), share);
  assert.doesNotMatch(sure, /per hour|an hour/, "no profit per hour is claimed");
  assert.match(sure, /community table by Krakenbul \(Prohibited Library\) for patch .*only partly verified/);
}

async function main(): Promise<void> {
  assert.equal(planDocument().league, FIXTURE_LEAGUE);
  const dir = mkdtempSync(join(tmpdir(), "craft-plans-"));
  try {
    testFolder(dir);
    testFileCap(dir);
    testShipped();
    await testRoute();
    testMoney();
    testWording();
    testBudget();
    testSteps();
    testFloor();
    testRecipe();
    testRisk();
    testGuessedPrice();
    testGoal();
    testChoices();
    testLinks();
    testAge();
    testFigures(served, FIXTURE_NOW);
    testFields(served, FIXTURE_NOW);
    testWalk(served);
    testBrief();
    testBlocking();
    testRound8();
    testBlockedWording();
    testChoice(served, dir);
    await testReview(served, dir);
    testScreen();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log("ALL PASS — craft plan page");
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
