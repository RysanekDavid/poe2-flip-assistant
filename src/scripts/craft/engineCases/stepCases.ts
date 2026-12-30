import assert from "node:assert/strict";
import { buildPlanDocument } from "../../../core/craft/engine/documentBuild";
import { groupItems } from "../../../core/craft/engine/documentGroups";
import { chainOf } from "../../../core/craft/engine/documentSteps";
import { choicesAt, solveBest, type PlanInput, type Route } from "../../../core/craft/engine/plan";
import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { assumedPrice } from "../../../core/craft/engine/prices";
import { ASSUMPTIONS, forPlayers, plainText, searchLimits, textOf } from "../../../core/craft/engine/remarks";
import { repricedWorlds, turningPrice } from "../../../core/craft/engine/turningPrices";
import { planCraft } from "../../../core/craft/engine/verdict";
import { physicalBow } from "../../../core/craft/targets/physicalBow";
import { compileTarget } from "../../../core/craft/engine/compile";
import type { TargetSpec } from "../../../core/craft/engine/target";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { LEAGUE, near, priced, syntheticWeights, testPrices, TOY_CATALOG, TOY_WEIGHTS } from "./fixtures";
import { toyInput, white } from "./handCases";
import { inputOf, magicTop, saleOf, white as whiteBow } from "./weaponCases";

/** What a player needs to follow a plan document to its end, checked on plans small enough to work out by hand. */

function toyDocument(input: PlanInput, more: Partial<Parameters<typeof buildPlanDocument>[0]> = {}): PlanDocument {
  const plan = planCraft(input, { closeCalls: false, walks: 4_000 });
  return buildPlanDocument({
    id: "toy", title: "Toy", league: LEAGUE, now: 0, cat: TOY_CATALOG, weights: TOY_WEIGHTS, bases: [{ base: "Toy Bow", input, plan }], saleShares: [], sales: [], otherMaterials: [],
    assumptions: ["exact words", ...ASSUMPTIONS], leftOut: [], notes: [forPlayers("plain words")], ...more,
  });
}

/** One base in ten hits; the other nine are given up, and only the per-base figures know about them. */
function basesGivenUp(): void {
  const doc = toyDocument(toyInput({ prices: testPrices({ transmute: 1, chaos: 0.05, exalted: 0.0025 }), starts: [white(priced(1))], sale: {}, goal: "own-use" }), { missShare: 0.8 });
  const [start] = doc.starts;
  const dropped = doc.plan!.steps.find((s) => s.stop === "new-base")!;
  assert.equal(dropped.reached, 0, "the last base is never one that was given up");
  near(dropped.reachedPerBase!, 0.9, "but nine bases in ten are", 0.01);
  const [first] = doc.plan!.steps;
  assert.equal(first!.reachedPerBase, 1);
  near(first!.leads!.find((l) => l.next.stepId === dropped.id)!.chance, 0.9, "nine uses in ten lead there", 1e-3);
  assert.deepEqual(start!.basesEnd, { dropped: 0.9, soldUnfinished: 0, finished: 0.1 });
  near(start!.materials![0]!.used, 10, "ten orbs per finished item", 0.6);
  near(start!.materials![0]!.cost! + start!.price.value! * start!.materials![0]!.used, start!.moneyNeeded!.mean, "orbs and bases make up the money needed", 0.01);
  assert.ok(start!.materials![0]!.assumed && start!.misses!.leaves === 20 && start!.misses!.bring === 0);
  assert.deepEqual(doc.prices.perDivine, { exalted: 400, chaos: 20, capturedAt: null });
  assert.deepEqual(doc.remarks!.filter((r) => r.audience === "developer").map((r) => r.text), ["exact words", ...ASSUMPTIONS.filter((a) => a.plain == null).map((a) => a.text)]);
  assert.ok(doc.remarks!.some((r) => r.about === "note" && r.audience === "player" && r.text === "plain words"));
}

/** How something was found out is nothing a player should have to read. */
function plainRemarks(cat: CraftCatalog): void {
  for (const plain of ["on 99% of worn bows", "see the case at 12:34", "read from prices.json", "LocalAddedPhysicalDamage5 is out"]) assert.throws(() => plainText({ text: "x", plain }), /not for players/);
  const limitsOf = (spec: TargetSpec): ReturnType<typeof searchLimits> => searchLimits([compileTarget({ cat, spec, weights: syntheticWeights(cat, spec.itemClass, spec.base) })]);
  const own = [...ASSUMPTIONS, ...limitsOf(physicalBow()), ...physicalBow().plainNotes.map(forPlayers), ...physicalBow().leftOut.map((x) => forPlayers(x.why))];
  for (const r of own) plainText(r);
  // round 6: only the tiers that really are averaged may be called that
  const averaged = (spec: TargetSpec): string => limitsOf(spec).map(textOf).filter((x) => /average value/.test(x)).join();
  const { classes, results, ...rest } = physicalBow();
  const [flat] = classes.filter((c) => c.id === "fp");
  const apart: TargetSpec = { ...rest, results: results.slice(-1), classes: [...classes.filter((c) => /^pp/.test(c.id)), { ...flat!, minLevel: 75, maxLevel: 75 }] };
  assert.equal(averaged(apart), "", "no tier is averaged where every wanted mod is one tier");
  assert.match(averaged({ ...apart, classes: [...apart.classes.slice(0, -1), flat!] }), new RegExp(`: ${flat!.label}\\.$`), "only the mod that stands for several");
  for (const what of ["Orb of Alchemy", "Lesser and normal essences", "Corrupted and special essences"]) assert.ok(limitsOf(apart).some((r) => textOf(r).startsWith(what) && r.plain != null), `${what} are named as left out`);
  const input = inputOf(cat, saleOf(cat, {}), [whiteBow]);
  assert.ok(planCraft(input, { closeCalls: false, walks: 10 }).worlds.get(82)!.graph.unpricedNames.every((n) => /^[A-Z]/.test(n)), "materials go by their names in the game");
}

/** An owned base with one try left: what it takes until an item is finished, not until this one is given up. */
function ownedToTheEnd(): void {
  const doc = toyDocument(toyInput({ prices: testPrices({ transmute: 1 }), starts: [{ ...white(priced(1)), id: "own", owned: true }, white(priced(1))], sale: {}, goal: "own-use" }));
  const own = doc.starts.find((s) => s.owned)!;
  near(own.moneyNeeded!.mean, 2, "one try", 0.01);
  near(own.ownItem!.givenUp, 0.9, "which misses nine times in ten");
  near(own.ownItem!.untilFinished, 1 + 0.9 * 20, "and then ten bases follow", 1e-3);
}

/** 50 for one hit in ten, the base costs 1: the craft pays while the orb costs less than 4. */
function turning(): void {
  const input = toyInput({ prices: testPrices({ transmute: 1 }), starts: [white(assumedPrice(1, "test"))], sale: { hit: priced(50) } });
  const { worlds } = planCraft(input, { closeCalls: false, walks: 10 });
  const found = turningPrice(input.prices, "transmute", (prices) => {
    const tried = { ...input, prices };
    const best = solveBest(tried, repricedWorlds(worlds, prices));
    return best && { input: tried, best };
  })!;
  assert.deepEqual([found.turns.length, found.turns[0]!.side, found.turns[0]!.changes.includes("verdict"), found.turns[0]!.turns], [1, "above", true, "not worth crafting"]);
  near(found.turns[0]!.price, 4, "where it stops paying", 0.03);
  const doc = toyDocument(input, { turningPrices: [found] });
  assert.deepEqual([doc.turningPrices![0]!.turns[0]!.inRange, doc.turningPrices![0]!.assumed], [false, 1]);
}

/** Every rule holds for all the plan's items it is true of, and every item the plan can meet has one place. */
function rulesHold(route: Route): void {
  const chain = chainOf(route);
  const { groups, groupOf } = groupItems(route, chain);
  const { world: { graph }, solution } = route;
  assert.equal(groupOf.size, chain.groups.order.length, "nothing the plan can meet is left out");
  assert.equal(groups.reduce((n, g) => n + g.states.length, 0), groupOf.size, "or listed twice");
  const said = new Map<string, string>();
  for (const { rule, states } of groups) {
    const does = new Set(states.map((s) => choicesAt(graph, solution, s)[0]!.id));
    assert.equal(does.size, 1, `one thing to do: ${rule}`);
    if (rule == null) continue;
    assert.ok(!said.has(rule), `one step per rule: ${rule}`);
    said.set(rule, [...does][0]!);
  }
  if (groupOf.size > 500) assert.ok(groups.length < groupOf.size / 2, `${groups.length} situations for ${groupOf.size} items`);
}

export function runStepCases(cat: CraftCatalog): void {
  basesGivenUp();
  ownedToTheEnd();
  plainRemarks(cat);
  turning();
  const input = inputOf(cat, saleOf(cat, { pp1: 5, pp2: 2 }), [whiteBow, magicTop(1)]);
  for (const r of planCraft(input, { closeCalls: false, walks: 100 }).routes) rulesHold(r);
}
