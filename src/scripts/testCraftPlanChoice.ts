/* The first screen: which bow, what each takes, whether buying beats crafting, and the production
 * state without any plan. Called by testCraftPlanPage. No figure here comes from the market. */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import { answerOf } from "../components/craft/plan/answerModel";
import { adviceOf, bowsOf, notCounted, referenceLines, unaskedText, type Buying } from "../components/craft/plan/buyingModel";
import { basesText, grouped, planKey, planName, welcomeOf } from "../components/craft/plan/choiceModel";
import { aimedItem, boughtView, contextOf, itemView } from "../components/craft/plan/docItemView";
import { strayText, supplyText } from "../components/craft/plan/figures";
import { changeOf, shortMod } from "../components/craft/plan/follow/walkText";
import { instructionsOf } from "../components/craft/plan/howToModel";
import { plainName } from "../components/craft/plan/plainNames";
import { changeText } from "../components/craft/plan/resultModel";
import type { PlanDocument } from "../core/craft/engine/planDocument";
import { craftPlans } from "../core/craft/plans/servedPlans";
import { craftPlansResponseSchema, type ServedPlan } from "../lib/craftPlanContract";
import { resolveBudget } from "../lib/craftBudget";
import { FIXTURE_LEAGUE, FIXTURE_NOW, goalDocument, item, mod, planDocument, STEPS } from "./craftPlanFixture";

// the app's router and its web font cannot load in plain Node: stand in for the two modules that need them
function standIn(path: string, exports: Record<string, unknown>): void {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports } as unknown as NodeJS.Module;
}
standIn("../components/shell/useTabRoute", { useTabRoute: () => ({ go: () => {} }) });
standIn("../components/shell/PanelLoading", { PanelLoading: () => null });
standIn("../components/craft/cost/useCraftBudget", {
  useCraftBudget: (chaosPerDivine: number | null) => ({ ...resolveBudget({ unit: "div" }, null, chaosPerDivine), chaosPerDivine, setAmount: () => {}, setUnit: () => {}, resetToNetWorth: null }),
});
const { PlanScreen } = require("../components/craft/plan/CraftPlanPage") as typeof import("../components/craft/plan/CraftPlanPage");
const { RollAgain } = require("../components/craft/plan/RollAgain") as typeof import("../components/craft/plan/RollAgain");

type Served = (over?: Partial<ServedPlan>) => ServedPlan;

const SKILLS = "+2 to Level of all Attack Skills";
const HOURS_AGO = new Date(FIXTURE_NOW - 2 * 3_600_000).toISOString();

function ask(value: number, minDps: number, label: string): NonNullable<Buying["floor"]> {
  const search = { status: "priced" as const, value, low: value, high: value, kind: "ask" as const, source: "trade2" as const, capturedAt: HOURS_AGO, ageHours: 0, sellers: 9, matched: 50, reason: "made up", id: `rare-${minDps}`, label, minDps };
  return { value, low: value - 1, high: value + 1, from: [search] };
}

const buying = (over: Partial<Buying> = {}): Buying => ({ decision: "not-measured", text: "x", finishedDps: { typical: 361, low: 318, high: 493 }, craftCost: 11.2, same: null, floor: null, missing: [], stronger: null, ...over });

/** A bow plan that asks for attack skill levels, with a welcome mod. */
function skillsDocument(over: Partial<Buying> = {}, decided: Partial<PlanDocument["verdict"]> = {}): PlanDocument {
  const base = goalDocument();
  const wanted = [
    { label: "135%+ Physical Damage", side: "prefix" as const, options: [] },
    { label: SKILLS, side: "suffix" as const, options: [] },
    { label: "flat Physical Damage, third tier or better", side: "prefix" as const, options: [] },
  ];
  const results = [{ label: "bow", finished: true, needs: [{ count: 1, anyOf: ["135%+ Physical Damage"] }, { count: 1, anyOf: [SKILLS] }] }];
  const title = "Physical bow to use: 135%+ Physical Damage and +2 to Attack Skills, flat Physical Damage welcome";
  const verdict = { ...base.verdict, kind: "unknown" as const, missing: ["what a finished one like it costs to buy"], breakEven: { of: "buying it: craft only when it costs more than this", value: 10.7 }, ...decided };
  return { ...base, title, goal: { label: "x", wanted, results }, verdict, buying: buying(over) };
}

/** Two bows where the steps pay for more than the goal asks, each with its own limit. */
function testBows(): void {
  const plain = { craftCost: 10.19, finishedDps: { typical: 380, low: 324, high: 454 } };
  const two = bowsOf(skillsDocument({ craftCost: 10.69, plain, notInDps: [] }), null);
  assert.deepEqual(two.map((b) => b.cost), ["10.2 div to craft", "10.7 div to craft"]);
  assert.match(two[0]!.name, /^Just meets the goal/);
  assert.match(two[0]!.limit!, /more than 10\.2 div/);
  assert.match(two[1]!.limit!, /more than 10\.7 div/);
  assert.match(two[0]!.dps!, /About 380 physical DPS/);
  assert.match(adviceOf(skillsDocument({ plain }), null)!.text, /either bow below/);
  assert.match(two[1]!.limit!, /^Follow these steps only if/);

  const elements = ["flat Fire Damage or flat Cold Damage or flat Lightning Damage"];
  const elemental = skillsDocument({ notInDps: elements });
  assert.equal(notCounted(elemental), "The elemental damage is not in the DPS figure.");
  assert.deepEqual(bowsOf(elemental, null).map((b) => b.limit), [null], "the advice already says the one limit");
  assert.equal(notCounted(skillsDocument({ notInDps: [] })), null);

  const notAsked = ["135%+ Physical Damage", "Attack Speed"];
  const dear = skillsDocument({ decision: "buy", plain, stronger: { ...ask(14, 500, "rare bow, 500+"), beats: 0.75, notAsked } }, { kind: "buy", missing: [], breakEven: null });
  assert.equal(unaskedText(dear, null), "The search behind the 14 div price did not ask for: 135%+ Physical Damage; Attack Speed. Check they are all on a bow before you pay.");
  assert.match(referenceLines(dear, null, FIXTURE_NOW).at(-1)!, /Its search did not ask for: 135%\+ Physical Damage; Attack Speed\./);
  assert.ok(bowsOf(dear, null).every((b) => b.limit === null), "buying is settled, so no limit is given");
}

function testBuying(): void {
  const open = skillsDocument({ floor: ask(2, 350, "rare bow, 350+ physical DPS"), missing: [SKILLS], stronger: { ...ask(14, 500, "rare bow, 500+ physical DPS with skills"), beats: 0.9 } });
  assert.match(adviceOf(open, null)!.text, /Nobody measured what one like it costs to buy\. Craft only if buying one costs more than 10\.7 div/);
  assert.match(bowsOf(open, null)[0]!.dps!, /^About 361 physical DPS on average with runes in, 318 to 493 eight times in ten/);
  testBows();
  const [floor, stronger] = referenceLines(open, null, FIXTURE_NOW);
  assert.match(floor!, /same damage but without \+2 to .*Attack Skills: asked at 2 div.*priced 2\.0 h ago/, "the difference is named with the price");
  assert.match(stronger!, /^A stronger one \(rare bow, 500\+ physical DPS with skills\): asked at 14 div.*9 in 10 of the bows you would finish/);
  assert.deepEqual(referenceLines(skillsDocument(), null, FIXTURE_NOW), ["No price of a bow like this, or near it, was measured."]);
  assert.match(adviceOf({ ...open, buying: undefined }, null)!.text, /was not measured/);
  assert.equal(adviceOf(planDocument(), null), null);
  const fire = { ...open, goal: { ...open.goal, wanted: [{ label: "Adds # to # Fire Damage", side: "prefix" as const, options: [] }] } };
  assert.equal(bowsOf(fire, null)[0]!.dps, null, "physical damage says nothing about an elemental bow");
  assert.equal(answerOf(open, null).headline.startsWith("To craft it, buy a "), true, "the craft is still the answer");

  const dear = skillsDocument({ decision: "buy", craftCost: 17.5, stronger: { ...ask(14, 500, "rare bow, 500+"), beats: 0.75 } }, { kind: "buy", missing: [], breakEven: null });
  assert.match(adviceOf(dear, null)!.text, /^Buy instead of crafting: a stronger one is asked at 14 div, and crafting yours takes (17\.5|18) div/);
  assert.match(answerOf(dear, null).headline, /^Don't craft this: buy a stronger one for about 14 div/);
  assert.match(adviceOf(skillsDocument({ decision: "craft" }), null)!.text, /^Crafting is cheaper than buying/);
}

/** The chance of meeting an item without a step: per finished item where the plan says it. */
function testStray(): void {
  const sale = planDocument();
  const goal = goalDocument();
  const with_ = (doc: PlanDocument, over: Partial<NonNullable<PlanDocument["plan"]>>): PlanDocument => ({ ...doc, plan: { ...doc.plan!, ...over } });
  assert.equal(strayText(sale), null);
  assert.equal(strayText(with_(sale, { strayShare: 0.033 })), "About 1 base in 30 comes to an item this plan has no step for.");
  assert.match(strayText(with_(sale, { strayShare: 0.004 }))!, /^Fewer than 1 base in 100/);
  assert.equal(strayText(with_(sale, { strayShare: 0.01, strayPerItem: 0.0253 })), "Up to one sale, bases given up included, the chance to meet an item with no step is about 3%.");
  assert.match(strayText(with_(goal, { strayPerItem: 0.004 }))!, /^On the way to one finished bow, .* is under 1%\.$/);
  assert.equal(strayText(with_(goal, { strayShare: 0.02, strayPerItem: 0 })), null);
}

function testModel(served: Served): void {
  const skills = skillsDocument();
  assert.deepEqual(planName(skills), { head: "Physical bow", detail: "135%+ Physical Damage and +2 to Attack Skills" });
  assert.equal(welcomeOf(skills), "flat Physical Damage");
  assert.equal(aimedItem(skills, contextOf(skills, skills.starts[0]!))!.note, "Welcome, not needed: flat Physical Damage");
  assert.equal(welcomeOf(planDocument()), null);
  assert.notEqual(planKey(skills), planKey(goalDocument()), "goal documents share an id");

  const speed = "#% increased Attack Speed";
  const companion = `${speed} / Companions have #% increased Attack Speed`;
  const option = { modId: "s1", text: "(17-19)% increased Attack Speed", name: "x", level: 75, tier: 1 };
  const quick = { ...skills, goal: { ...skills.goal, wanted: [{ label: speed, side: "suffix" as const, options: [option] }, { label: companion, side: "suffix" as const, options: [] }], results: [{ label: "bow", finished: true, needs: [{ count: 1, anyOf: [speed, companion] }] }] } };
  const [line] = aimedItem(quick, contextOf(quick, quick.starts[0]!))!.item.lines;
  assert.equal(line!.text, "17%+ increased Attack Speed (or a companion Attack Speed mod)", "a roll, not a tier number");

  const dear = served({ document: { ...skills, title: "b", starts: [{ ...skills.starts[0]!, net: -99 }] } });
  const order = grouped([dear, served(), served({ document: skills })]);
  assert.deepEqual([order.sell.length, order.use.map((p) => p.document.title)], [1, [skills.title, "b"]]);
  assert.deepEqual([basesText(1.06), basesText(2.2), basesText(41.97)], ["usually 1 base", "about 2.2 bases", "about 42 bases"]);

  testStray();
  const start = planDocument().starts[0]!;
  assert.equal(supplyText(start, null), null);
  const supply = { read: 10, matched: 546, worthBuying: 4, total: 6.5, sales: 6.1, hours: 0.45 };
  assert.match(supplyText({ ...start, supply }, null)!, /^Of the 10 cheapest of 546 listed bases, 4 are worth buying: together about 6\.5 div profit from some 6 sales in 27 minutes/);
  assert.match(supplyText({ ...start, supply: { ...supply, worthBuying: 0 } }, null)!, /none is cheap enough/);
}

function testNames(): void {
  assert.equal(plainName("Adds # to # Physical Damage, best tier"), "Flat Physical Damage, best tier");
  assert.equal(shortMod("Adds # to # Physical Damage, best tier"), "flat phys", "not the same as the % mod");
  assert.equal(plainName("Adds # to # Fire Damage"), "Adds Fire Damage");
  const hybrid = "#% increased Physical Damage / +# to Accuracy Rating, best tier";
  assert.equal(plainName(hybrid), "Increased Physical Damage and Accuracy Rating, best tier", "not read as the plain % mod");
  assert.equal(shortMod(hybrid), "phys + accuracy");
  assert.equal(plainName("#% increased Attack Speed / Companions have #% increased Attack Speed"), "Increased Attack Speed");

  const base = skillsDocument();
  const label = "135%+ Physical Damage";
  const wanted = [label, `${label}, best tier`, "Adds # to # Physical Damage, best tier", "Adds # to # Physical Damage, second or third tier"].map((l) => ({ label: l, side: "prefix" as const, options: [] }));
  const results = [{ label: "bow", finished: true, needs: [{ count: 1, anyOf: [label, `${label}, best tier`] }] }];
  const both = { ...base, goal: { label: "x", wanted, results } };
  assert.equal(aimedItem(both, contextOf(both, both.starts[0]!))!.item.lines[0]!.text, label, "the narrower wording adds nothing");
  assert.equal(welcomeOf(both), "Flat Physical Damage", "one name for every tier of it");
}

/** Sockets: the orb before the rune, the rune shown once it is in, and the damage a re-roll waits for. */
function testSockets(): void {
  const skills = skillsDocument();
  const marked = item("rare", [{ kind: "mark", side: "suffix", label: "Forgemark", minModLevel: 35 }]);
  assert.deepEqual(changeOf(marked, item("rare", [])).removed, ["Forgemark (suffix)"], "a mark lost to an orb is a change");
  const bare = item("rare", [mod(SKILLS, "suffix")]);
  assert.deepEqual(changeOf(bare, { ...bare, craftedLimit: 2 }).added, ["Astrid's Creativity in a socket"]);

  const tiers = [155, 135].map((low, i) => ({ modId: `p${i}`, text: `(${low}-${low + 14})% increased Physical Damage`, name: "x", level: 60, tier: i + 2 }));
  const bought = item("magic", [mod("135%+ Physical Damage", "prefix", { options: tiers })]);
  const floor = { base: "Bow", itemClass: "Bows", ilvl: 81, floor: { label: "135%+ Physical Damage", min: 140 } };
  assert.equal(boughtView(bought, floor).item.lines[0]!.text, "140%+ increased Physical Damage", "what to search for");
  assert.match(itemView(bought, floor).lines[0]!.text, /135-169/, "later the mod may have been rolled again");

  const filled = itemView({ ...bare, freeSockets: 0 }, { ...floor, runes: { label: "Greater Iron Rune", sockets: 2 } });
  assert.deepEqual([filled.sockets, filled.augments], [2, ["Greater Iron Rune", "Greater Iron Rune"]]);

  const socketed = { ...bare, freeSockets: 0 };
  const put = changeText({ ...STEPS[1]!, item: bare }, { ...STEPS[1]!.outcomes[0]!, item: socketed }, { ...floor, runes: { label: "Greater Iron Rune", sockets: 2 } });
  assert.equal(put, "+ Greater Iron Rune ×2", "what went in, not just that sockets changed");

  const material = (id: string, label: string, qty: number) => ({ id, label, qty, price: 1 });
  const socket = (id: string, label: string) => ({ ...STEPS[1]!, action: { id: "socket.x", kind: "socket" as const, label: "x", cost: 2, materials: [material(id, label, 2), material("artificers", "Artificer's Orb", 2)] } });
  const said = (id: string, label: string): string[] => instructionsOf(socket(id, label), {}, contextOf(skills, skills.starts[0]!)).map((l) => l.text);
  const astrid = said("astrids-creativity", "Astrid's Creativity");
  assert.match(astrid[0]!, /^If the bow has no empty augment socket, add one first/, "the socket before the rune");
  assert.match(astrid[1]!, /^Put Astrid's Creativity into an empty augment socket.*cannot be taken out again/);
  assert.match(said("greater-iron-rune", "Greater Iron Rune")[1]!, /^Put a Greater Iron Rune into each empty augment socket/);

  const rule = (chance: number, at: string, below: number) => ({ when: ["hybrid", at], below, chance, used: 1 });
  const rollAgain = { text: "x", material: material("divine", "Divine Orb", 1), used: 0.1, rules: [rule(0.03, "at 40%", 483), rule(0.02, "at 36%", 475)] };
  const shown = textOf(markup(createElement(RollAgain, { step: { ...STEPS[0]!, rollAgain } })));
  assert.match(shown, /use a Divine Orb again while its physical damage per second is below.*For a bow with hybrid:.*below 483 with at 40%.*below 475 with at 36%/);
}

const screen = (plans: ServedPlan[], state: "ready" | "not-configured" = "ready"): string =>
  textOf(markup(createElement(PlanScreen, { data: { state, currentLeague: FIXTURE_LEAGUE, plans, broken: [] }, nowMs: FIXTURE_NOW })));

function testScreens(served: Served): void {
  const dear = skillsDocument({ decision: "buy", stronger: { ...ask(4, 500, "rare bow, 500+"), beats: 0.75 } }, { kind: "buy", missing: [], breakEven: null });
  const plans = [served(), served({ document: dear }), served({ document: goalDocument() })];
  const chooser = screen(plans);
  assert.match(chooser, /Which bow do you want\?.*community table.*A bow to sell.*A bow to use yourself/);
  assert.match(chooser, /Buy instead of crafting.*Physical bow 135%\+ Physical Damage and \+2 to Attack Skills/, "said before anything else on that card");
  assert.match(chooser, /Money needed, average.*Money needed, 8 times in 10.*Profit per base.*Profit per sale.*sales lose money/i, "the risk next to the profit");
  assert.match(chooser, /Whether buying it finished is cheaper was not measured\./);
  assert.doesNotMatch(chooser, /per hour|Follow along/, "no plan is shown before one is chosen");

  const single = screen([served({ document: dear })]);
  assert.match(single, /Don't craft this: buy a stronger one.*These are asking prices.*Cost to get the item.*If you craft anyway, buy this.*Follow along/, "the money comes before the thing to buy");
  assert.doesNotMatch(single, /Which bow|Choose another bow/);
}

/** Production has no plan folder: the tab is the planner's notice and nothing else. */
function testUnconfigured(dir: string): void {
  const body = craftPlansResponseSchema.parse(craftPlans("", FIXTURE_NOW));
  assert.deepEqual([body.state, body.plans, body.broken], ["not-configured", [], []]);
  const page = screen([], "not-configured");
  assert.match(page, /The planner is off while its calculation is rebuilt\./);
  assert.match(page, /Mod pool.*Craft moves/);
  assert.doesNotMatch(page, /Which bow|Craft plan|Follow along|not shown|does not exist/);
  const empty = join(dir, "empty-plans");
  mkdirSync(empty);
  assert.deepEqual(craftPlans(empty, FIXTURE_NOW).plans, []);
  assert.match(screen([]), /The planner is off/, "a folder without a plan reads the same");
}

export function testChoice(served: Served, dir: string): void {
  testBuying();
  testModel(served);
  testNames();
  testSockets();
  testScreens(served);
  testUnconfigured(dir);
}
