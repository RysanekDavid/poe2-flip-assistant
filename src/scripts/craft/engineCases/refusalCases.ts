import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PriceCoverageError, priceForLevel, type MeasuredPrice } from "../../../core/craft/engine/coverage";
import { StateCapError } from "../../../core/craft/engine/graph";
import { buildWorld, buildWorlds } from "../../../core/craft/engine/plan";
import { repriced } from "../../../core/craft/engine/repriced";
import { withPrice } from "../../../core/craft/engine/turningPrices";
import { classWeights, loadWeightTable, MissingWeightsError, parseWeightTable } from "../../../core/craft/engine/weights";
import { makeState } from "../../../core/craft/engine/state";
import { physicalBow } from "../../../core/craft/targets/physicalBow";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { parseAssumption } from "../planInputs";
import { priced, priceSteps, syntheticTable, syntheticWeights, testPrices } from "./fixtures";
import { PRICES } from "./weaponCases";

/** What the engine must refuse. */

function noWeights(cat: CraftCatalog): void {
  assert.throws(() => loadWeightTable(""), MissingWeightsError, "no table, no plan");
  assert.throws(() => loadWeightTable(join(tmpdir(), "no-such-weights.json")), "a missing file is an error, not a guess");
  const table = syntheticTable(cat, "Bows", "Warmonger Bow");
  assert.throws(() => classWeights(table, "Rings"), MissingWeightsError, "a class without weights");
  assert.throws(() => parseWeightTable({ ...table, classes: [{ ...table.classes[0]!, mods: { X: { weight: -1, inferred: false } } }] }), "a negative weight");
  const dir = mkdtempSync(join(tmpdir(), "craft-weights-"));
  try {
    writeFileSync(join(dir, "w.json"), JSON.stringify(table));
    assert.throws(() => loadWeightTable(join(dir, "w.json")), MissingWeightsError, "the test table is never planned with");
  } finally {
    rmSync(dir, { recursive: true });
  }
}

/** One tier without a weight stops the engine: it never fills in an even share. */
function gapInWeights(cat: CraftCatalog): void {
  const spec = physicalBow();
  const whole = syntheticWeights(cat, spec.itemClass, spec.base);
  const holed = { ...whole, weightOf: (id: string) => (/^LocalIncreasedPhysicalDamagePercent\d+$/.test(id) ? null : whole.weightOf(id)) };
  assert.throws(() => buildWorld({ cat, spec, weights: holed, prices: testPrices({}), starts: [] }), MissingWeightsError, "a gap is refused");
}

function stateCap(cat: CraftCatalog): void {
  const spec = physicalBow();
  const start = { id: "white", label: "white", ilvl: 82, state: makeState({ rarity: "N" }), price: priced(1) };
  const input = { cat, spec, weights: syntheticWeights(cat, spec.itemClass, spec.base), prices: testPrices({}, 1), starts: [start], stateCap: 50 };
  assert.throws(() => buildWorld(input), StateCapError, "too many items is an error, not a cut-off answer");
}

/** Round 6: a large goal has millions of actions, which fit into memory only while equal lists are kept once. */
function listsAreShared(cat: CraftCatalog): void {
  const spec = physicalBow();
  const starts = [83, 82].map((ilvl) => ({ id: `white-${ilvl}`, label: "white", ilvl, state: makeState({ rarity: "N" }), price: priced(1) }));
  const [high, low] = [...buildWorlds({ cat, spec, weights: syntheticWeights(cat, spec.itemClass, spec.base), prices: PRICES, starts }).values()];
  const [first, second] = [high!, low!].map((w) => w.graph.edges.flat());
  const lists = new Set(first!.map((e) => e.p));
  assert.ok(lists.size < 0.2 * first!.length, `chances: ${lists.size} lists for ${first!.length} actions`);
  assert.equal(new Set([...lists].map((p) => p.join())).size, lists.size, "each of them once");
  const known = new Set(first!.map((e) => e.next));
  assert.ok(second!.filter((e) => known.has(e.next)).length > 0.95 * second!.length, "another item level with the same mods uses the same lists of results");
  const [edges, tried] = [high!.graph.edges, repriced(high!.graph, withPrice(PRICES, "annul", 123)).edges];
  const uses = edges.map((list) => list.some((e) => e.action.materials.some((m) => m.id === "annul")));
  assert.ok(uses.includes(true) && uses.includes(false));
  assert.ok(tried.every((list, s) => (list === edges[s]) === !uses[s]), "another price of one material copies only the items it is used on");
  assert.equal(high!.ctx.adds.size, 0, "nothing is kept that only the building needs");
}

/** The case of round 1: ten listings of level 81 priced a base that has to be level 82. */
function priceCoverage(): void {
  const cheap: MeasuredPrice = { id: "warmonger-white", quote: priceSteps([[1, 0.04]])[0]!.quote, searchedFrom: 81, listed: Array.from({ length: 10 }, () => 81), asks: [] };
  assert.equal(priceForLevel(cheap, 81), cheap.quote, "it is the price of a level 81 base");
  assert.throws(() => priceForLevel(cheap, 82), PriceCoverageError, "and says nothing about level 82");
  assert.throws(() => priceForLevel({ ...cheap, listed: [82, 81, 84] }, 82), PriceCoverageError, "one lower listing is enough to spoil it");
  assert.throws(() => priceForLevel({ ...cheap, listed: [] }, 82), PriceCoverageError, "no listing proves nothing");
  assert.equal(priceForLevel({ ...cheap, listed: [82, 84] }, 82), cheap.quote, "unless every listing has the level");
  assert.throws(() => priceForLevel({ ...cheap, searchedFrom: 82 }, 81), PriceCoverageError, "a search from a higher level never saw the item");
}

/** Review finding 10: an empty value must not make a material free. */
function assumptions(): void {
  for (const text of ["sanguine-iron=", "sanguine-iron", "=1", "sanguine-iron=0", "sanguine-iron=-1", "sanguine-iron=x", "sanguine-iron=1::2", "a=1=2"]) assert.throws(() => parseAssumption(text), /--assume needs/, text);
  const [id, quote] = parseAssumption("sanguine-iron=0.8:0.6:1.2");
  assert.equal(id, "sanguine-iron");
  assert.ok(quote.status === "assumed" && quote.value === 0.8 && quote.low === 0.6 && quote.high === 1.2);
}

export function runRefusalCases(cat: CraftCatalog): void {
  noWeights(cat);
  gapInWeights(cat);
  stateCap(cat);
  listsAreShared(cat);
  priceCoverage();
  assumptions();
}
