import assert from "node:assert/strict";
import { buildPlanDocument, shareRow } from "../../../core/craft/engine/documentBuild";
import type { PlanInput } from "../../../core/craft/engine/plan";
import { PlanDocumentSchema, type PlanDocument } from "../../../core/craft/engine/planDocument";
import { planCraft } from "../../../core/craft/engine/verdict";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { LEAGUE, near, syntheticWeights } from "./fixtures";
import { inputOf, magicTop, saleOf, white } from "./weaponCases";

/** The plan as one document: valid, self-contained, and nothing of the weight table in it. */

const DAY = 86_400_000;

export function documentOf(cat: CraftCatalog, input: PlanInput): PlanDocument {
  const plan = planCraft(input, { closeCalls: false, walks: 3_000 });
  return buildPlanDocument({
    id: "test", title: "Test bow", league: LEAGUE, now: DAY, cat, weights: syntheticWeights(cat, input.spec.itemClass, input.spec.base), bases: [{ base: input.spec.base, input, plan }],
    saleShares: input.goal === "sell" ? [{ share: 0.8, current: true, ...shareRow(plan.best!) }] : [],
    sales: [], otherMaterials: [], assumptions: ["made up"], leftOut: [], notes: [],
  });
}

/** Every pointer leads to a step, every step says what to do, and chances add up. */
export function checkDocument(doc: PlanDocument): void {
  assert.deepEqual(PlanDocumentSchema.parse(JSON.parse(JSON.stringify(doc))), doc, "survives a file");
  assert.ok(!/"weight"/i.test(JSON.stringify(doc)), "no weights");
  assert.equal(doc.starts.filter((s) => s.chosen).length, 1);
  const { steps, startId } = doc.plan!;
  const ids = new Set(steps.map((s) => s.id));
  assert.equal(doc.starts.find((s) => s.chosen)!.id, startId);
  const bought = doc.starts.find((s) => s.chosen)!.item;
  const mods = bought.mods.map((m) => (m.kind === "mod" ? (({ boughtMinimum: _, ...rest }) => rest)(m) : m));
  assert.deepEqual(steps[0]!.item, { ...bought, mods }, "the first step is the start");
  for (const s of steps) {
    assert.ok((s.action == null) !== (s.stop == null), `${s.id}: an action or a stop`);
    if (s.brief) assert.ok(s.outcomes.length === (s.action?.kind === "mark" ? 1 : 0) && s.alternatives.length === 0, `${s.id}: told in short`);
    else assert.equal(s.outcomes.length > 0, s.action != null);
    if (s.action) near(s.outcomes.reduce((n, o) => n + o.chance, s.otherOutcomes), 1, `${s.id} adds up`, 0.01);
    for (const o of s.outcomes) assert.ok(o.next.label.length > 0 && (o.next.stepId == null || ids.has(o.next.stepId)), `${s.id}: where to go next`);
    for (const l of s.leads ?? []) assert.ok(l.when.length > 0 && (l.next.stepId == null || ids.has(l.next.stepId)) && (l.next.stepId ?? l.next.stop) != null, `${s.id}: where it leads`);
    if (s.action?.kind !== "socket") assert.ok((s.noStep ?? 0) < 0.05 && (s.noStep ?? 0) <= s.otherLeads! + 1e-3 || s.stop, `${s.id}: ${s.noStep} of its uses lead to nothing`);
    if (s.action) near(s.leads!.reduce((n, l) => n + l.chance, s.otherLeads!), 1, `${s.id}: its leads add up`, 0.01);
    if (s.action?.kind === "reveal") assert.ok(s.choose!.length > 0 && s.choose!.some((c) => c.keep), `${s.id}: what to take`);
  }
}

/** Share of bases that come to an item without a step, by following the document alone; what it only counts as "other" is lost on the way. */
function followed(doc: PlanDocument): { stray: number; other: number } {
  const steps = new Map(doc.plan!.steps.map((s) => [s.id, s]));
  let at = new Map([[doc.plan!.steps[0]!.id, 1]]);
  let [stray, other] = [0, 0];
  while (at.size > 0) {
    const next = new Map<string, number>();
    for (const [id, n] of at) {
      const s = steps.get(id)!;
      if (!s.action) continue;
      stray += n * (s.noStep ?? 0);
      other += n * Math.max(0, (s.otherLeads ?? 0) - (s.noStep ?? 0));
      for (const l of s.leads!) if (l.next.stepId != null) next.set(l.next.stepId, (next.get(l.next.stepId) ?? 0) + n * l.chance);
    }
    at = new Map([...next].filter(([, n]) => n > 1e-9));
  }
  return { stray, other };
}

/** How many mods one use adds to an item that keeps its rarity. */
const ADDS: Readonly<Record<string, readonly number[]>> = { chaos: [0], annul: [-1], exalt: [1, 2], fracture: [0], mark: [0], reforge: [0], reveal: [0], bone: [0, 1] };

/** Results are the item in hand with that change made, given-up ones too, and hardly a base leaves the steps. */
export function checkWalkable(doc: PlanDocument): void {
  let givenUp = 0;
  for (const s of doc.plan!.steps) {
    const adds = s.action && ADDS[s.action.kind];
    for (const o of adds ? s.outcomes : []) {
      assert.ok(adds!.includes(o.item.mods.length - s.item.mods.length), `${s.id}, ${s.action!.label}: ${s.item.label} -> ${o.item.label}`);
      if (o.next.stop) givenUp++;
    }
  }
  assert.ok(givenUp > 0, "given-up results are among them");
  const { strayShare, strayPerItem } = doc.plan!;
  const { stray, other } = followed(doc);
  assert.ok(strayPerItem! <= 0.05 && strayPerItem! >= strayShare!, `${strayPerItem} of the attempts leave the steps`);
  // what the leads leave out ends up somewhere too, and the figures in a file are rounded
  assert.ok(Math.abs(stray - strayShare!) <= other + 0.1 * strayShare! + 1e-3, `${strayShare} of the bases leave the steps, following it says ${stray} and ${other} unknown`);
  if (doc.plan!.steps.some((s) => s.noStep)) assert.ok(strayShare! > 0, "a gap is not nothing");
}

/** Every material a step, a reroll or a start uses is in the price list, and the ways a base ends add up. */
export function checkPrices(doc: PlanDocument): void {
  const listed = new Set(doc.prices.materials.map((m) => m.id));
  const steps = doc.plan!.steps.flatMap((s) => [...(s.action?.materials ?? []), ...(s.action?.reroll?.materials ?? [])]);
  for (const m of [...steps, ...doc.starts.flatMap((s) => s.materials ?? [])]) assert.ok(listed.has(m.id), `${m.id} has a price line`);
  for (const s of doc.starts.filter((x) => x.basesEnd)) near(s.basesEnd!.dropped + s.basesEnd!.soldUnfinished + s.basesEnd!.finished, 1, `${s.id}: how bases end`, 1e-3);
}

/** What the page's budget box needs, and older documents without it stay valid. */
function budget(doc: PlanDocument): void {
  const magic = doc.starts.find((s) => s.id === "magic")!;
  assert.ok(magic.item.mods.some((m) => m.kind === "mod" && m.wanted && m.boughtMinimum === 172), "what the search asked for");
  assert.ok(magic.basesPerSale! >= 1 && magic.noProfitChance! >= 0 && magic.noProfitChance! < 1);
  // the low end of the result is what one attempt in ten stays under
  if (magic.result!.low < 0) assert.ok(magic.noProfitChance! >= 0.1, "a tenth ends below a loss");
  else assert.ok(magic.noProfitChance! <= 0.1, "a tenth at most ends below zero");
  const older = { ...doc, starts: doc.starts.map(({ basesPerSale: _, noProfitChance: __, basesEnd: ___, secondsPerItem: ____, materials: _____, ...s }) => s), remarks: undefined, prices: { ...doc.prices, perDivine: undefined } };
  assert.ok(PlanDocumentSchema.safeParse(older).success, "a document without the newer fields");
}

export function runDocumentCases(cat: CraftCatalog): void {
  const doc = documentOf(cat, inputOf(cat, saleOf(cat, { pp1: 5, pp2: 2 }), [white, { ...magicTop(1), boughtMinimum: 172 }]));
  checkDocument(doc);
  checkPrices(doc);
  checkWalkable(doc);
  budget(doc);
  assert.equal(doc.mode, "sell");
  const [prefix] = doc.starts.find((s) => s.id === "magic")!.item.mods;
  assert.ok(prefix?.kind === "mod" && prefix.wanted && prefix.options.length === 1);
  assert.deepEqual([prefix.options[0]!.tier, prefix.options[0]!.text], [1, "(170-179)% increased Physical Damage"], "the mod a player would read");
  assert.ok(doc.plan!.steps.some((s) => s.item.mods.some((m) => m.kind === "mod" && m.crafted)), "crafted mods are flagged");
}
