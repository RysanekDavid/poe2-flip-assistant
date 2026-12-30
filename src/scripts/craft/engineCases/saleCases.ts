import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { outlooksOf } from "../../../core/craft/engine/effort";
import { buildWorld, buildWorlds, goalOf, solveRoutes, type PlanInput } from "../../../core/craft/engine/plan";
import { amountOf, type Valuer } from "../../../core/craft/engine/prices";
import { repriced } from "../../../core/craft/engine/repriced";
import { exitFacts, exitOf } from "../../../core/craft/engine/restart";
import { makeState } from "../../../core/craft/engine/state";
import type { EngineState } from "../../../core/craft/engine/types";
import { planCraft } from "../../../core/craft/engine/verdict";
import { seededRandom } from "../../../core/craft/engine/walks";
import { weaponValuer } from "../../../core/craft/engine/weaponValue";
import { rollBook } from "../../../core/craft/engine/weaponRolls";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { bowMarket, ownedStart, swordMarket } from "../weaponMarket";
import type { BowPrices } from "../planInputs";
import { LEAGUE, near, priced, testPrices, unpriced } from "./fixtures";
import { magicHit, toyInput, toyPlan, white } from "./handCases";
import { inputOf, saleOf } from "./weaponCases";

/** Findings of the fourth review: what items sell for, and what is said about prices nobody has. */

const magicItem = (classId: string): EngineState => makeState({ rarity: "M", prefix: [classId], suffix: ["ns1"] });

/** Finding 4: a roll under a measured step doesn't get that step's ask. */
function magicByRoll(cat: CraftCatalog): void {
  const sale = saleOf(cat, { pp1: 20, pp2: 10, pp3: 4, pp4: 1 });
  const valueOf = weaponValuer({ ...sale, target: buildWorld(inputOf(cat, sale, [])).ctx.target });
  const [top, third, fourth] = ["pp1", "pp3", "pp4"].map((c) => valueOf(magicItem(c)));
  near(top!.value!, 0.8 * 20, "170-179% all reach the 170% step");
  near(third!.value!, (0.8 * (15 * 4 + 5 * 1)) / 20, "of 135-154%, five in twenty only reach the 120% step");
  near(fourth!.value!, (0.8 * 15) / 25, "of 110-134%, ten in twenty-five reach none");
  near(fourth!.unknownShare!, 10 / 25, "and that part is unknown");
  near(fourth!.atMost!, 0.8, "worth the lowest step at most");
}

/** Finding 2: what a Greater orb can't roll has no part in the value of what it did roll. */
function rollsAboveTheFloor(cat: CraftCatalog): void {
  const { target } = buildWorld(inputOf(cat, saleOf(cat, {}), [])).ctx;
  const book = rollBook(cat, target, () => null);
  const mean = (token: string, side: "prefix" | "suffix", of: "attackSpeedPct" | "flat"): number =>
    book.rolls(makeState({ rarity: "R", prefix: [], suffix: [], [side]: [token] })).reduce((n, x) => n + x.p * x.loose.reduce((m, r) => m + r.p * (r[of] + x.fixed[of]), 0), 0);
  near(mean("as", "suffix", "attackSpeedPct"), 18, "17-19%, not a mix with 14-16%");
  assert.notEqual(target.classOf("LocalIncreasedAttackSpeed4"), "as", "a level 30 roll is never valued as the level 37 one");
  const blocker = target.classOf("LocalAddedPhysicalDamage5");
  assert.equal(blocker, target.classOf("LocalAddedPhysicalDamage1"), "one class of unwanted flat damage");
  assert.ok(mean(blocker, "prefix", "flat") > 1.5 * mean(`${blocker}:d`, "prefix", "flat"), "an orb of level 35+ skips the low tiers a bone can show");
}

/** Finding 3: the average sale hides how often one brings less than it cost. */
function drawnSales(cat: CraftCatalog): void {
  const input: PlanInput = { ...toyInput({ prices: testPrices({}), starts: [magicHit(priced(40))], sale: {} }), valuer: () => () => ({ value: 50, unknown: [], draw: (random) => ({ paid: random() < 0.6 ? 20 : 95, spent: 0 }) }) };
  const [facts] = planCraft(input, { closeCalls: false, walks: 200 }).facts;
  near(facts!.toOneSale!.lossChance, 0.6, "six sales in ten bring 20 for 40", 0.03);
  assert.deepEqual([facts!.result.mean, facts!.result.low, facts!.result.high], [10, -20, 55], "the mean stays, the range is that of single sales");
  // every value of the bow valuer is the mean of its own draws, divined or not
  const sale = saleOf(cat, { pp1: 20, pp4: 1 });
  const valueOf = weaponValuer({ ...sale, target: buildWorld(inputOf(cat, sale, [])).ctx.target });
  const random = seededRandom(3);
  for (const s of [magicItem("pp4"), makeState({ rarity: "R", prefix: ["pp1", "fp", "hy"], suffix: ["as", "ns1"] }), makeState({ rarity: "R", prefix: ["pp4", "fp"], suffix: ["ns1:l"] })]) {
    const v = valueOf(s);
    const draws = Array.from({ length: 20_000 }, () => v.draw!(random)).map((x) => x.paid - x.spent);
    near(draws.reduce((a, b) => a + b, 0) / draws.length, v.value!, "mean of the draws", 0.03 * v.value!);
  }
}

/** Findings 5 and 6: no stats, no price and hearsay are each called what they are. */
function honestMarkets(cat: CraftCatalog): void {
  const measured: BowPrices = new Map(["rare-400", "warmonger-magic-120", "obliterator-magic-120", "obliterator-white"].map((id) => {
    const quote = { status: "priced", league: LEAGUE, value: 2, low: 2, high: 2, sellers: null, matched: null, depth: null, kind: "ask", source: "trade2", capturedAt: 1, confidence: "low", reason: "made up", queryUrl: null } as const;
    return [id, { id, quote, searchedFrom: 81, listed: [81], asks: [] }];
  }));
  assert.throws(() => bowMarket(cat, measured, LEAGUE, "Crude Bow"), /no base stats/);
  const guardian = bowMarket(cat, measured, LEAGUE, "Guardian Bow");
  assert.ok([...guardian.magic, ...guardian.whites].every((m) => m.quote.status === "unknown"), "known stats, but nobody measured its price");
  assert.equal(amountOf(bowMarket(cat, measured, LEAGUE, "Obliterator Bow").magic.find((m) => m.step === 120)!.quote), 2);
  const dir = mkdtempSync(join(tmpdir(), "craft-engine-"));
  try {
    const path = join(dir, "heard.json");
    writeFileSync(path, JSON.stringify({ source: "heard in a video", capturedAt: 1_700_000_000_000, steps: [{ at: 700, value: 10 }], magic: { pp1: 40 } }));
    const { magic, steps } = swordMarket(path, LEAGUE, "Greatsword");
    for (const quote of [magic[0]!.quote, steps[0]!.quote]) assert.ok(quote.status === "assumed" && /heard in a video/.test(quote.reason) && quote.low < quote.value, "an assumption with a range, never a trade");
  } finally {
    rmSync(dir, { recursive: true });
  }
}

/** Finding 8: an item taken over from another plan is charged for the time it still takes. */
function knownItemsTakeTime(): void {
  const input: PlanInput = { ...toyInput({ prices: testPrices({ transmute: 1, annul: 0.4, aug: 0.6 }), starts: [white(priced(5))], sale: {}, goal: "own-use", times: { click: 30, reveal: 1, buy: 60, sell: 120 } }), rate: 0.01 };
  const [route] = solveRoutes(input, buildWorlds(input));
  const { world, solution } = route!;
  const facts = exitFacts(world.graph, goalOf(input, world));
  const outlooks = outlooksOf(world.graph, solution, facts);
  assert.ok(outlooks[route!.state]!.seconds > 100, "the plan takes a while");
  world.graph.states.forEach((_, s) => near(exitOf({ ...facts, known: outlooks }, s, solution.restart).value, solution.value[s]!, `item ${s} is worth what the plan says`, 1e-4));
}

/** Finding 9: the omen behind a second set of options is a material like any other. */
function rerollsArePriced(cat: CraftCatalog): void {
  const own = { id: "own", label: "own", ilvl: 82, price: priced(1), state: makeState({ rarity: "R", prefix: ["pp1"], suffix: ["?p-"] }) };
  const input = inputOf(cat, saleOf(cat, {}), [own]);
  const { graph } = buildWorld({ ...input, prices: testPrices({ "omen-of-abyssal-echoes": 1 }) });
  const rerolls = (g: typeof graph): number[] => [...new Set(g.edges.flatMap((l) => l.flatMap((e) => e.reroll ?? [])))];
  assert.deepEqual([rerolls(graph), rerolls(repriced(graph, testPrices({ "omen-of-abyssal-echoes": 10 })))], [[1], [10]]);
}

/** Finding 10: an owned item nobody can price is not free; the answer is the price it turns at. */
function ownedWithoutPrice(cat: CraftCatalog): void {
  const { target } = buildWorld(inputOf(cat, saleOf(cat, {}), [])).ctx;
  const nobody: Valuer = () => ({ value: null, unknown: ["no such search"] });
  const item = { rarity: "magic" as const, mods: [{ text: "175% increased Physical Damage", side: "prefix" as const, tier: 1, kind: "explicit" as const, wanted: true }], openPrefix: 0, openSuffix: 1 };
  const read = ownedStart(cat, target, item, nobody, LEAGUE, null).start.price;
  assert.ok(read.status === "unknown" && /no such search/.test(read.reason));
  assert.equal(amountOf(ownedStart(cat, target, item, nobody, LEAGUE, 3).start.price), 3, "the player can say what it is worth");
  // the wanted item in hand saves ten tries at 2 div, so it is used unless somebody pays more than that
  const plan = toyPlan({ prices: testPrices({ transmute: 1 }), starts: [magicHit(unpriced("an owned item"), true), white(priced(1))], sale: {}, goal: "own-use" });
  assert.equal(plan.best!.start.id, "white", "nothing is recommended on a price nobody knows");
  assert.ok(plan.verdict.kind === "unknown" && plan.verdict.breakEven);
  near(plan.verdict.breakEven.value, 20, "the price it turns at", 1e-3);
}

export function runSaleCases(cat: CraftCatalog): void {
  magicByRoll(cat);
  rollsAboveTheFloor(cat);
  drawnSales(cat);
  honestMarkets(cat);
  knownItemsTakeTime();
  rerollsArePriced(cat);
  ownedWithoutPrice(cat);
}
