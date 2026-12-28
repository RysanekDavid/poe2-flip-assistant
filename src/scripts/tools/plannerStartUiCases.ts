/* Planner UI model for mod pools and the start choice (no React): the requests "Plan it" sends in
 * each start mode, pool slots and their request indices, pool mode on/off, the live check with pools,
 * the bought base's total and its trade-search body. Imported by testPlannerUi.ts. */
import assert from "node:assert/strict";
import { liveCheck, NO_POOLS, toRequest, type PlannerInput, type SlotPick } from "../../components/craft/planner/plannerModel";
import { withAlternative } from "../../components/craft/planner/alternativesModel";
import {
  askPatch,
  keepAsk,
  baseLinkRequest,
  CARRIED_CLEARED_NOTE,
  carriedRef,
  cheaperPlan,
  compactNames,
  DEFAULT_START,
  poolFromSide,
  poolProblems,
  poolSlot0,
  requestsFor,
  totalWithBase,
  withPool,
  withSlots,
} from "../../components/craft/planner/plannerStartModel";
import type { AlternativeView, PlanResponse } from "../../lib/tools/craftPlannerContract";

const p = (family: string, side: SlotPick["side"], minModId: string, source: SlotPick["source"] = "natural"): SlotPick => ({ family, side, source, minModId, fractured: false });
const COLD = p("ColdDamage", "prefix", "AddedColdDamage7");
const FIRE = p("FireDamage", "prefix", "AddedFireDamage7");
const LIGHT = p("LightningDamage", "prefix", "AddedLightningDamage7");
const RARITY = p("ItemFoundRarityIncrease", "suffix", "ItemFoundRarityIncrease3");

const ring = (patch: Partial<PlannerInput> = {}): PlannerInput => ({
  itemClass: "Rings",
  base: "Breach Ring",
  ilvl: 82,
  slots: { prefix: [COLD, FIRE, null], suffix: [RARITY, null, null] },
  includeUnverified: false,
  quality: null,
  pools: NO_POOLS,
  start: DEFAULT_START,
  ...patch,
});

function testPoolMode(): void {
  const on = withPool(ring(), "prefix", poolFromSide(ring().slots, "prefix"), 3);
  assert.deepEqual(on.pools.prefix, { candidates: [COLD, FIRE], need: 2 }, "pool mode moves the side's ordinary picks in, needing as many");
  assert.deepEqual(on.slots.prefix, [null], "one single-mod prefix slot is left (cap 3 − need 2)");
  const grown = withPool(on, "prefix", { candidates: [COLD, FIRE, LIGHT], need: 3 }, 3);
  assert.deepEqual(grown.slots.prefix, [], "need 3 takes every prefix slot");
  const off = withPool(grown, "prefix", null, 3);
  assert.deepEqual([off.pools.prefix, off.slots.prefix], [null, [null, null, null]], "pool off: three empty slots again");
  assert.deepEqual(poolProblems({ prefix: { candidates: [COLD], need: 1 }, suffix: null }), ["the prefix pool needs at least two mods"]);
  const c = liveCheck(grown.slots, { p: 3, s: 3 }, 50, null, grown.pools);
  assert.deepEqual([c.p.used, c.s.used], [3, 1], "pool slots count toward the side");
}

function testRequests(): void {
  const input = withPool(ring(), "prefix", { candidates: [COLD, FIRE, LIGHT], need: 2 }, 3);
  const cmp = requestsFor(input);
  assert.deepEqual(cmp.primary.targets.map((t) => t.minModId), ["ItemFoundRarityIncrease3"], "the single rarity stays a target");
  assert.deepEqual(cmp.primary.groups, [{ side: "prefix", need: 2, candidates: [COLD, FIRE, LIGHT].map((x) => ({ family: x.family, minModId: x.minModId })) }]);
  assert.equal(cmp.primary.start, undefined, "comparing: the primary plan starts clean");
  assert.deepEqual(cmp.bought?.start, { kind: "bought", carried: null, askDiv: null }, "…and the bought one lets the planner pick (no price typed yet)");
  assert.equal(requestsFor({ ...input, start: { ...DEFAULT_START, mode: "clean" } }).bought, null);
  assert.equal(poolSlot0(input.slots, input.pools, "prefix"), 1, "pool slots come after the single targets");
  const bought = { ...input, start: { mode: "bought" as const, carried: [{ kind: "pool" as const, side: "prefix" as const }], fractured: true, askDiv: 70, priced: null, note: null } };
  assert.deepEqual(requestsFor(bought).primary.start, { kind: "bought", carried: [{ ref: 1, fractured: true }], askDiv: 70 }, "a carried pool = its first slot; the price goes along, it decides whether a miss is worth repairing");
  assert.equal(carriedRef(input.slots, input.pools, { kind: "slot", side: "suffix", slot: 1 }), null, "an empty slot carries nothing");
}

function testTotals(): void {
  const plan = {
    totals: { div: { point: 40, low: 20, high: 90 }, exalt: null, basis: "estimate" as const },
    start: { kind: "bought" as const, rarity: "Rare" as const, carried: [{ ref: 0, fractured: true, modIds: ["AddedColdDamage7", "AddedFireDamage7"], text: "any of: …" }], askDiv: null, assumedDiv: null, buys: { point: 1, low: 1, high: 1 } },
    base: { name: "Breach Ring", itemClass: "Rings" as const, ilvl: 82 },
  };
  assert.deepEqual(totalWithBase(plan, 65), { point: 105, low: 85, high: 155 });
  assert.equal(totalWithBase(plan, null), null, "no price: the total waits for it");
  assert.equal(totalWithBase({ ...plan, start: { kind: "clean" } }, 65), null);
  assert.deepEqual(baseLinkRequest(plan as unknown as PlanResponse), { itemClass: "Rings", base: "Breach Ring", ilvl: 82, rarity: "Rare", carried: [{ modIds: ["AddedColdDamage7", "AddedFireDamage7"], fractured: true }] });
}

function testNames(): void {
  assert.equal(compactNames(["Adds # to # Cold damage to Attacks", "Adds # to # Fire damage to Attacks", "Adds # to # Physical Damage to Attacks"]), "Adds # to # Cold · Fire · Physical damage to Attacks");
  assert.equal(compactNames(["+#% to Fire Resistance", "+#% to all Elemental Resistances"]), "+#% to Fire Resistance · all Elemental Resistances");
  assert.equal(compactNames(["+# to Strength", "#% increased Rarity of Items found"]), "+# to Strength · #% increased Rarity of Items found");
}

/** A carried chip whose slot empties or takes another mod is dropped with a note; a tier change keeps it. */
function testStaleCarried(): void {
  const start = { ...DEFAULT_START, mode: "bought" as const, fractured: false, carried: [{ kind: "slot" as const, side: "prefix" as const, slot: 0 }, { kind: "slot" as const, side: "suffix" as const, slot: 0 }] };
  const input = ring({ start });
  const emptied = withSlots(input, { ...input.slots, prefix: [null, FIRE, null] });
  assert.deepEqual(emptied.start.carried, [start.carried[1]], "the emptied slot's chip goes");
  assert.equal(emptied.start.note, CARRIED_CLEARED_NOTE, "…and the player is told");
  assert.deepEqual(requestsFor(emptied).primary.start, { kind: "bought", carried: [{ ref: 1, fractured: false }], askDiv: null }, "the remaining chip still reaches the server");
  const swapped = withSlots(input, { ...input.slots, prefix: [LIGHT, FIRE, null] });
  assert.deepEqual(swapped.start.carried, [start.carried[1]], "another mod in the slot is not the carried one");
  const tier = withSlots(input, { ...input.slots, prefix: [{ ...COLD, minModId: "AddedColdDamage6" }, FIRE, null] });
  assert.equal(tier.start, input.start, "a tier change keeps the chip, no note");
  const alt: AlternativeView = {
    changes: [{ kind: "drop", target: 0, side: "prefix", family: COLD.family, from: { modId: COLD.minModId, text: "Adds # to # Cold damage to Attacks", level: 60, k: 7, n: 9 } }],
    targets: [FIRE, RARITY].map((x) => ({ family: x.family, side: x.side, minModId: x.minModId, fractured: false })),
    totals: { div: null, basis: "estimate" },
    impractical: false,
  };
  const next = withAlternative(input, alt);
  assert.deepEqual([next.start.carried, next.start.note], [[start.carried[1]], CARRIED_CLEARED_NOTE], "a cheaper-targets chip that drops the carried mod clears its pick");
  assert.deepEqual(requestsFor(next).primary.start, { kind: "bought", carried: [{ ref: 1, fractured: false }], askDiv: null }, "rarity is now target 1");
}

/** The "cheaper" badge compares whole totals; a clean total without its base can only lose to a bought one under it. */
function testCheaperBadge(): void {
  const totals = (point: number) => ({ div: { point, low: point, high: point }, exalt: null, basis: "estimate" as const });
  const bought = (point: number) => ({ totals: totals(point), start: { kind: "bought" as const, rarity: "Rare" as const, carried: [], askDiv: null, assumedDiv: null, buys: { point: 1, low: 1, high: 1 } } });
  const clean = { totals: totals(10), start: { kind: "clean" as const } };
  assert.equal(cheaperPlan(clean, bought(5), 100), null, "a bought total over the clean one: the clean base's price could still tip it");
  assert.equal(cheaperPlan(clean, bought(5), 3), "bought", "a bought total under the clean one before its base: cheaper whatever that base costs");
  assert.equal(cheaperPlan(clean, bought(5), 5), null, "a tie with the clean total before its base earns no badge");
  assert.equal(cheaperPlan(clean, bought(5), null), null);
  assert.equal(cheaperPlan(bought(30), bought(5), 10), "bought", "both with the base: the cheaper wins");
  assert.equal(cheaperPlan(bought(5), bought(5), 10), null, "a tie earns no badge");
  assert.equal(cheaperPlan(bought(30), bought(5), null), null, "no price: neither total is whole");
}

/** A price typed for one base must never reach the server as the price of another. */
function testAskBelongsToItsBase(): void {
  const input = ring();
  const card = (modIds: string[], fractured: boolean, on = input) => ({ req: toRequest(on), start: { kind: "bought" as const, rarity: "Magic" as const, carried: [{ ref: 0, fractured, modIds, text: "…" }], askDiv: null, assumedDiv: 1, buys: { point: 9, low: 9, high: 9 } } });
  const fire = card([FIRE.minModId], false);
  const edit = (cur: PlannerInput, patch: Partial<PlannerInput>): PlannerInput => keepAsk(cur, { ...cur, ...patch });
  const type = (cur: PlannerInput, on: ReturnType<typeof card>, v: number | null): PlannerInput => edit(cur, { start: { ...cur.start, ...askPatch(cur, on, v) } });
  const ask = (x: PlannerInput) => [x.start.askDiv, x.start.priced];

  const priced = type(input, fire, 2);
  assert.deepEqual(requestsFor(priced).bought?.start, { kind: "bought", carried: [{ ref: 1, fractured: false }], askDiv: 2 }, "comparing: the re-plan starts from the priced base, not from a new pick");
  assert.deepEqual(requestsFor(type(priced, fire, null)).bought?.start, { kind: "bought", carried: null, askDiv: null }, "price cleared: the planner picks again");
  assert.equal(type(priced, fire, 4).start.askDiv, 4, "a corrected price stays");
  assert.equal(keepAsk(priced, withSlots(priced, { ...priced.slots, prefix: [null, FIRE, null] })).start.askDiv, 2, "a change elsewhere on the item keeps it");

  const prefixes = (list: PlannerInput["slots"]["prefix"]) => ({ slots: { ...priced.slots, prefix: list } });
  const others: Array<[string, Partial<PlannerInput>]> = [
    ["another tier", prefixes([COLD, { ...FIRE, minModId: "AddedFireDamage6" }, null])],
    ["another mod", prefixes([COLD, LIGHT, null])],
    ["another item level", { ilvl: input.ilvl - 10 }],
    ["another base", { base: "Gold Ring" }],
    ["a mod that must be fractured", prefixes([{ ...COLD, fractured: true }, FIRE, null])],
    ["another start mode", { start: { ...priced.start, mode: "bought" } }],
  ];
  for (const [what, patch] of others) assert.deepEqual(ask(edit(priced, patch)), [null, null], `${what}: its price goes`);

  const stale = [card(["GoneMod1"], false), card([FIRE.minModId], false, { ...input, base: "Gold Ring" }), card([FIRE.minModId], false, { ...input, ilvl: 70 }), card([FIRE.minModId], false, { ...input, ...prefixes([{ ...COLD, fractured: true }, FIRE, null]) })];
  for (const c of stale) assert.equal(askPatch(input, c, 2), null, "a card of another item can't be priced");

  const any = (candidates: SlotPick[]) => withPool(input, "prefix", { candidates, need: 1 }, 3);
  const [two, three] = [any([COLD, FIRE]), any([COLD, FIRE, LIGHT])];
  const pool = (on: PlannerInput) => card([COLD.minModId, FIRE.minModId], true, on);
  assert.equal(askPatch(two, pool(two), 3)?.askDiv, 3, "a pool's own card takes the price");
  assert.equal(askPatch(three, pool(two), 3), null, "a wider pool is another base");
  assert.equal(askPatch(two, fire, 3), null, "a single mod turned into a pool too");
  assert.equal(askPatch(input, pool(two), 3), null, "and a pool turned back into a single mod");
}

/** A cheaper-variant chip re-plans at once: the request it sends and the input it saves must agree on the price. */
function testAskThroughAlternative(): void {
  const mustFracture = { ...COLD, fractured: true };
  const base = ring();
  const input: PlannerInput = { ...base, slots: { ...base.slots, prefix: [mustFracture, FIRE, null] }, start: { ...DEFAULT_START, askDiv: 3, priced: { carried: [{ kind: "slot", side: "prefix", slot: 1 }], fractured: false } } };
  const lower = "AddedColdDamage6";
  const text = "Adds # to # Cold damage to Attacks";
  const alt: AlternativeView = {
    changes: [{ kind: "relax", target: 0, side: "prefix", family: COLD.family, from: { modId: COLD.minModId, text, level: 60, k: 7, n: 9 }, to: { modId: lower, text, level: 50, k: 6, n: 9 } }],
    targets: toRequest({ ...input, slots: { ...input.slots, prefix: [{ ...mustFracture, minModId: lower }, FIRE, null] } }).targets,
    totals: { div: null, basis: "estimate" },
    impractical: false,
  };
  const next = withAlternative(input, alt);
  const saved = keepAsk(input, withSlots(input, next.slots));
  assert.deepEqual(requestsFor(next), requestsFor(saved), "sent = saved");
  assert.equal(next.start.askDiv, null);
}

/** The same with the player's own chips. */
function testAskWithChips(): void {
  const chip = (side: "prefix" | "suffix", slot: number) => ({ kind: "slot" as const, side, slot });
  const input = ring({ start: { ...DEFAULT_START, mode: "bought", fractured: true, carried: [chip("prefix", 1)], askDiv: 3 } });
  const card = { req: toRequest(input), start: { kind: "bought" as const, rarity: "Rare" as const, carried: [{ ref: 1, fractured: true, modIds: [FIRE.minModId], text: "…" }], askDiv: 3, assumedDiv: null, buys: { point: 1, low: 1, high: 1 } } };
  assert.deepEqual(askPatch(input, card, 5), { askDiv: 5 }, "the card shows the chips' base");
  const switched = keepAsk(input, { ...input, start: { ...input.start, carried: [chip("prefix", 0)] } });
  assert.equal(switched.start.askDiv, null, "another chip is another base");
  assert.equal(askPatch(switched, card, 5), null, "and the old card can't price it");
  assert.equal(askPatch({ ...input, start: { ...input.start, fractured: false } }, card, 5), null, "nor a base without the fracture");
  const tier = keepAsk(input, withSlots(input, { ...input.slots, prefix: [COLD, { ...FIRE, minModId: "AddedFireDamage6" }, null] }));
  assert.deepEqual([tier.start.carried.length, tier.start.askDiv], [1, null], "a tier change keeps the chip and drops the price");
  const stray = { ...input, start: { ...DEFAULT_START, mode: "bought" as const, askDiv: 5 } };
  assert.deepEqual(requestsFor(stray).primary.start, { kind: "bought", carried: null, askDiv: null }, "a price with no base named never reaches the server");
}

export function runStartUiCases(): void {
  testAskBelongsToItsBase();
  testAskWithChips();
  testAskThroughAlternative();
  testStaleCarried();
  testCheaperBadge();
  testNames();
  testPoolMode();
  testRequests();
  testTotals();
}
