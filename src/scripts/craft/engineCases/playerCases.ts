import assert from "node:assert/strict";
import { planChain } from "../../../core/craft/engine/chain";
import { groupItems } from "../../../core/craft/engine/documentGroups";
import { buildPlanDocument, strayNote } from "../../../core/craft/engine/documentBuild";
import type { LayoutLimits } from "../../../core/craft/engine/documentLayout";
import { goalTarget } from "../../../core/craft/engine/goal";
import { PER_HOUR } from "../../../core/craft/engine/handling";
import type { PlanInput } from "../../../core/craft/engine/plan";
import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { makeState } from "../../../core/craft/engine/state";
import { textOf } from "../../../core/craft/engine/remarks";
import type { TargetSpec } from "../../../core/craft/engine/target";
import { planCraft, type CraftPlan } from "../../../core/craft/engine/verdict";
import { physicalBow } from "../../../core/craft/targets/physicalBow";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { heldItem, isAbout } from "../stepText";
import { playDocument, playedText, type PlayerTally } from "../followDocument";
import { LEAGUE, near, priced, priceSteps, syntheticWeights, testPrices, TOY_CATALOG, TOY_WEIGHTS, toyTarget } from "./fixtures";
import { toyInput, white as toyWhite } from "./handCases";
import { inputOf, magicTop, saleOf, white } from "./weaponCases";

/** Round 8: a player who has only the document's text and lists meets what the document says he will. */

const MATERIALS = { transmute: 0.01, aug: 0.01, chaos: 0.02, "greater-chaos-orb": 0.05, regal: 0.02, annul: 0.5, "greater-essence-of-abrasion": 0.1, "greater-exalted-orb": 0.1, "sanguine-iron": 0.3, "fracturing-orb": 0.2,
  "omen-of-greater-exaltation": 0.3, "preserved-jawbone": 0.1, "omen-of-the-liege": 0.2, "omen-of-abyssal-echoes": 1, "astrids-creativity": 0.3, artificers: 0.01, "greater-iron-rune": 0.04, divine: 1 };

/** Physical damage and attack speed: an item that can't get there any more is worth another base, whatever a reveal adds to it. */
function bowToKeep(): TargetSpec {
  const { classes, results, ...rest } = physicalBow();
  const kept = classes.filter((c) => ["pp1", "pp2", "fp", "as", "aa", "lv"].includes(c.id));
  const [first] = results;
  return { ...rest, classes: kept, results: [{ ...first!, id: "kept", label: "bow to keep", grade: 1, rarity: "R", full: true, acceptable: false, needs: [{ anyOf: ["pp1", "pp2"], count: 1 }, { anyOf: ["fp"], count: 1 }, { anyOf: ["as", "aa"], count: 1 }] }] };
}

interface Played {
  plan: CraftPlan;
  doc: PlanDocument;
  tally: PlayerTally;
}

function play(cat: CraftCatalog, input: PlanInput, runs: number, limits?: LayoutLimits): Played {
  const plan = planCraft(input, { closeCalls: false, walks: 3_000 });
  const doc = buildPlanDocument({
    id: "test", title: "Test bow", league: LEAGUE, now: 0, cat, weights: syntheticWeights(cat, input.spec.itemClass, input.spec.base), bases: [{ base: input.spec.base, input, plan }],
    saleShares: [], sales: [], otherMaterials: [], assumptions: [], leftOut: [], notes: [], ...(limits ? { limits } : {}),
  });
  const route = plan.best!;
  return { plan, doc, tally: playDocument(doc, { route, prices: input.prices, sale: { ...saleOf(cat, { pp1: 5, pp2: 2 }), target: route.world.ctx.target }, runs, seed: 21 }) };
}

const toKeep = (cat: CraftCatalog): PlanInput => ({ ...inputOf(cat, saleOf(cat, {}), [white, magicTop(1)]), spec: bowToKeep(), prices: testPrices(MATERIALS), goal: "own-use", rate: 5 / PER_HOUR, valuer: () => () => ({ value: null, unknown: ["a bow"] }) });
const toSell = (cat: CraftCatalog): PlanInput => inputOf(cat, saleOf(cat, { pp1: 5, pp2: 2 }), [white, magicTop(1)]);

/** Chaos Orbs on a weak base: rares that lost the mod the craft is built around are sold for the damage left on them, or dropped. */
function toSellWeak(cat: CraftCatalog): PlanInput {
  const start = { ...magicTop(1), label: "magic bow, 110%+ physical", state: makeState({ rarity: "M", prefix: ["pp4"], suffix: ["ns1"] }) };
  const sale = { ...saleOf(cat, { pp4: 0.2 }), steps: priceSteps([[200, 0.2], [300, 0.5], [450, 4], [550, 40]]) };
  const prices = testPrices({ chaos: 0.001, "preserved-jawbone": 0.1, "greater-essence-of-abrasion": 0.1, "greater-exalted-orb": 0.1, "greater-iron-rune": 0.04, artificers: 0.01, divine: 1 });
  return { ...inputOf(cat, sale, [start]), prices };
}

/** Some of the simulator's odds are not quite the plan's: it knows which mod an unwanted one is. */
const ALIKE = 0.12;
const NOISE = 3;

/** What the document says about being lost is what happened to the player. */
function asStated({ doc, tally: t }: Played, what: string): void {
  const { strayPerItem, unlistedPerItem, steps } = doc.plan!;
  const share = t.strayed / t.items;
  const told = playedText(doc, t);
  assert.equal(t.misread, 0, `${what}: a text that is true of the wrong item. ${told}`);
  near(share, strayPerItem!, `${what}: ${told}`, ALIKE * strayPerItem! + NOISE * Math.sqrt((share * (1 - share) + 1e-4) / t.items));
  near(t.unlisted / t.items, unlistedPerItem!, `${what}: ${told}`, ALIKE * unlistedPerItem! + NOISE * Math.sqrt((unlistedPerItem! + 1e-3) / t.items));
  const [met, stated] = steps.reduce(([a, b], s) => {
    const use = t.uses.get(s.id);
    return use ? [a + use.noStep, b + use.all * (s.noStep ?? 0)] : [a, b];
  }, [0, 0]);
  near(met, stated, `${what}: results without a step, step by step`, ALIKE * stated + NOISE * Math.sqrt(stated + 1));
}

/** The list a player goes by: no two options read the same, and equals stand in one order everywhere. */
function listsReadable({ doc }: Played): void {
  assert.ok(doc.notes.some((n) => /Of equals, take the highest on this list/.test(n)), "the order is part of the text");
  const lists = doc.plan!.steps.flatMap((s) => (s.choose ? [s.choose] : []));
  let equals = 0;
  for (const list of lists) {
    assert.equal(new Set(list.map((c) => c.name)).size, list.length, `told apart: ${list.map((c) => c.name).join("; ")}`);
    list.slice(1).forEach((c, k) => {
      const before = list[k]!;
      assert.ok(before.worth >= c.worth - 1e-3 * Math.max(1, Math.abs(c.worth)) && (before.keep || !c.keep), "best first, those worth keeping in front");
      if (before.worth !== c.worth) return;
      equals++;
      const wanted = (x: typeof c): boolean => x.mod.kind === "mod" && x.mod.wanted;
      assert.ok(wanted(before) || !wanted(c) || before.keep !== c.keep, `of equals a wanted mod comes first: ${before.name}, ${c.name}`);
    });
  }
  assert.ok(equals > 0 && lists.some((l) => l.some((c) => c.name!.includes("unwanted lich ")) && l.some((c) => /^unwanted (prefix|suffix)$/.test(c.name!))), "there are equals, and lich mods beside ordinary ones");
}

/**
 * Three bases in ten get the low tier, which keeps the wanted one out, and are given up. The other seven are
 * to be made rare; with room for one step there is none that says so.
 */
function noStepByHand(): void {
  const input = toyInput({ spec: toyTarget({ rare: true }), prices: testPrices({ transmute: 1, regal: 1 }), starts: [toyWhite(priced(1))], sale: {}, goal: "own-use" });
  const plan = planCraft(input, { closeCalls: false, walks: 500 });
  const doc = buildPlanDocument({
    id: "toy", title: "Toy", league: LEAGUE, now: 0, cat: TOY_CATALOG, weights: TOY_WEIGHTS, bases: [{ base: "Toy Bow", input, plan }],
    saleShares: [], sales: [], otherMaterials: [], assumptions: [], leftOut: [], notes: [], limits: { full: 1, brief: 0 },
  });
  const { steps, strayShare, strayPerItem, unlistedPerItem } = doc.plan!;
  assert.equal(steps.length, 1);
  assert.deepEqual([steps[0]!.noStep, steps[0]!.otherLeads, steps[0]!.leads!.map((l) => [l.chance, l.next.stop])], [0.7, 0.7, [[0.3, "new-base"]]], "a line that says to give it up is enough; what follows the rest is missing");
  assert.deepEqual([strayShare, strayPerItem, unlistedPerItem], [0.7, 1, 0], "seven bases in ten, and every item that gets finished");
}

/** Rare results are left out of a step's lines although they have a step, and the player is told how often. */
function unlistedIsSaid(): void {
  const said = (strayPerItem: number, unlistedPerItem: number): string => strayNote({ strayPerItem, unlistedPerItem }, "goal").map(textOf).join(" ");
  assert.match(said(0.036, 0.137), /the chance to meet one without a step is about 4%\. An item that your step doesn't list may still have a step: look for it by the mods on it\. That happens about once in 7 finished items\.$/);
  assert.match(said(0, 1.26), /^An item that your step .* about 1\.3 times per finished item\.$/);
  assert.equal(said(0, 0.0004), "", "nothing worth a remark");
}

/** Every item the plan can meet, and the rules a reader finds true of it: that of its own step and no other. */
function oneRuleEach({ plan }: Played): void {
  const route = plan.best!;
  const { graph, ctx } = route.world;
  const { groups, groupOf } = groupItems(route, planChain(graph, route.solution, [route.state]));
  const rules = groups.map((g) => g.rule);
  for (const [s, own] of groupOf) {
    const state = graph.states[s]!;
    const item = heldItem(ctx.target, { ...state, prefix: state.prefix.tokens, suffix: state.suffix.tokens });
    const fits = rules.filter((rule) => rule != null && isAbout(rule, item));
    assert.deepEqual(fits, rules[own] == null ? [] : [rules[own]], `one step for ${item.line}`);
  }
}

/** A name that another one begins with would be true of both mods. */
function namesApart(cat: CraftCatalog): void {
  const { spec } = goalTarget(cat, {
    label: "a fast bow", itemClass: "Bows", base: "Warmonger Bow", ilvl: 82,
    wanted: [{ side: "prefix", anyOf: [{ mod: "Adds # to # Physical Damage", minTier: 3 }] }, { side: "suffix", label: "Attack Speed", anyOf: [{ mod: "#% increased Attack Speed" }] }],
    extras: [{ side: "prefix", label: "best tier", anyOf: [{ mod: "Adds # to # Physical Damage", minTier: 1 }], worth: 5, from: "made up" }],
  });
  const labels = spec.classes.map((c) => c.label);
  assert.ok(labels.includes("plain Attack Speed") && labels.some((l) => l.endsWith(", also for Companions")) && labels.some((l) => l.endsWith(", best tier")), labels.join("; "));
  for (const a of labels) assert.ok(!labels.some((b) => b.startsWith(`${a}, `)), `"${a}" is also true of another: ${labels.join("; ")}`);
}

/** What is left on a rare without its main mod is said in words the item shows. */
function givenUp(cat: CraftCatalog): void {
  const played = play(cat, toSellWeak(cat), 4_000);
  asStated(played, "a weak base");
  oneRuleEach(played);
  const texts = played.doc.plan!.steps.flatMap((s) => [s.group?.rule ?? "", ...(s.leads ?? []).map((l) => l.when)]);
  assert.ok(texts.some((t) => /^Rare without any mod the craft is built around, but with .*an unwanted prefix/.test(t)), "such rares come up");
  assert.ok(!texts.some((t) => /modifier level/.test(t)), "no player sees the modifier level of a mod");
}

export function runPlayerCases(cat: CraftCatalog): void {
  namesApart(cat);
  noStepByHand();
  givenUp(cat);
  unlistedIsSaid();
  for (const input of [toKeep(cat), toSell(cat)]) {
    const [whole, cut] = [play(cat, input, 6_000), play(cat, input, 6_000, { full: 30, brief: 0 })];
    asStated(whole, `${input.goal}, every step`);
    assert.ok(whole.doc.plan!.strayPerItem! <= 0.05, "hardly anybody is lost");
    asStated(cut, `${input.goal}, 30 steps`);
    assert.ok(cut.doc.plan!.strayPerItem! > 0.05 && cut.doc.plan!.steps.some((s) => s.noStep! > 0.02), "with gaps to count");
    listsReadable(whole);
    oneRuleEach(whole);
  }
}
