import assert from "node:assert/strict";
import { judgeBar, tally, type CaseResult } from "../../../core/craft/engine/corpus/bar";
import { parseCase, type CraftCase } from "../../../core/craft/engine/corpus/schema";
import { scoreCaseOnGoal, type GoalCaseScore, type GoalDecision, type Play } from "../../../core/craft/engine/corpus/scoreGoal";
import { statedPrices } from "../../../core/craft/engine/corpus/statedPrices";
import type { Row } from "../../../core/craft/engine/corpus/row";
import { summaryText } from "../../../core/craft/engine/corpus/summary";
import { PER_HOUR } from "../../../core/craft/engine/handling";
import { makeState } from "../../../core/craft/engine/state";
import { classWeights, parseWeightTable, type ClassWeights } from "../../../core/craft/engine/weights";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { playChoice } from "../playChoice";
import { priced, syntheticTable, syntheticWeights, testPrices } from "./fixtures";

/** Scoring a made-up expert on what the case sets out to make, without a sale price, and the bar on top. */

const TOP = { text: "175% increased Physical Damage", side: "prefix", tier: 1, kind: "explicit", wanted: true };
const FLAT = { text: "Adds 20 to 40 Physical Damage", side: "prefix", tier: 1, kind: "explicit", wanted: true };
const junk = (side: string, n: number) => Array.from({ length: n }, () => ({ text: "unnamed", side, tier: null, kind: "explicit", wanted: false }));
const RATE = 5 / PER_HOUR;
const PRICES = { transmute: 0.001, aug: 0.001, annul: 0.3, exalted: 0.05, regal: 0.05, "greater-exalted-orb": 0.2, "perfect-exalted-orb": 3, "greater-essence-of-abrasion": 3 };
const KEYS = [{ text: "#% increased Physical Damage", side: "prefix", minTier: 1 }, { text: "Adds # to # Physical Damage", side: "prefix" }];

interface Move {
  do: string;
  materials?: string[];
  mods?: object[];
  rarity?: string;
  open?: [number, number];
  cost?: number;
}

interface Setup {
  keys?: object[];
  start?: object;
  prices?: Readonly<Record<string, number>>;
  weights?: ClassWeights;
}

const caseOf = (moves: readonly Move[], setup: Setup = {}): CraftCase => parseCase({
  videoId: "made-up", itemClass: "Bows", base: "Warmonger Bow", ilvl: 82, start: setup.start ?? null,
  target: { keyMods: setup.keys ?? KEYS, acceptedSideMods: [] },
  decisions: moves.map((m, i) => ({
    n: i + 1, t: "0:01",
    state: { rarity: m.rarity ?? "rare", mods: m.mods ?? [], openPrefix: m.open?.[0] ?? 0, openSuffix: m.open?.[1] ?? 0, otherState: null },
    action: { do: m.do, materials: m.materials ?? [], omens: [], side: null }, statedCostDiv: m.cost ?? null,
  })),
}, "made-up");

function score(cat: CraftCatalog, moves: readonly Move[], setup: Setup = {}): GoalCaseScore {
  const made: GoalCaseScore | { why: string } = scoreCaseOnGoal({
    cat, weights: setup.weights ?? syntheticWeights(cat, "Bows", "Warmonger Bow"), prices: testPrices(setup.prices ?? PRICES), stateCap: 50_000, timePrice: RATE, base: "Warmonger Bow",
    marketStarts: () => [{ id: "white", label: "white", ilvl: 82, state: makeState({ rarity: "N" }), price: priced(0.5) }],
  }, caseOf(moves, setup));
  assert.ok("decisions" in made, "the case states a goal");
  return made;
}

const scored = (d: GoalDecision): { row: Row; play: Play | null } => {
  assert.ok("row" in d, "scored by cost");
  return d;
};

/** A made-up world where flat damage is common and percent damage rare; `even` knows nothing of that. */
function weightsOf(cat: CraftCatalog, even: boolean): ClassWeights {
  const table = syntheticTable(cat, "Bows", "Warmonger Bow");
  const made = Object.fromEntries(Object.entries(table.classes[0]!.mods).map(([id, m]) => {
    const text = cat.mods[id]!.text.replaceAll("\n", " ");
    const skewed = /Adds .*Physical Damage/.test(text) ? 20_000 : /increased Physical Damage/.test(text) ? 50 : 1_000;
    return [id, { ...m, weight: even ? 1_000 : skewed }];
  }));
  return classWeights(parseWeightTable({ ...table, classes: [{ ...table.classes[0]!, mods: made }] }), "Bows");
}

/** The expert plays by the uneven odds. An engine that has every mod equally likely must not pass. */
const BY_THE_ODDS: readonly Move[] = [
  { do: "exalt", materials: ["Perfect Exalted Orb"], mods: [TOP, ...junk("suffix", 1)], open: [2, 2] },
  { do: "exalt", materials: ["Perfect Exalted Orb"], mods: [TOP, ...junk("prefix", 1), ...junk("suffix", 1)], open: [1, 2] },
  { do: "transmute", materials: ["Orb of Transmutation"], rarity: "white" },
  { do: "essence", materials: ["Greater Essence of Abrasion"], rarity: "magic", mods: [TOP], open: [0, 1] },
];

const resultOf = (s: GoalCaseScore): CaseResult => ({ videoId: "made-up", itemClass: "Bows", rows: s.decisions.map((d) => scored(d).row), derived: [], plan: s.plan, bill: null, planner: null, failed: null });

function weightsDecide(cat: CraftCatalog): void {
  const bar = (even: boolean) => judgeBar([resultOf(score(cat, BY_THE_ODDS, { weights: weightsOf(cat, even) }))]);
  const of = (even: boolean, name: RegExp) => bar(even).criteria.find((c) => name.test(c.name))!;
  assert.equal(of(false, /^agreement/).status, "pass", of(false, /^agreement/).detail);
  assert.equal(of(true, /^agreement/).status, "fail", of(true, /^agreement/).detail);
  assert.equal(of(false, /illegal/).status, "pass");
  assert.equal(bar(true).passed, false);
  assert.equal(bar(false).passed, false, "four decisions are not a bar passed");
}

/** An essence nobody would list writes junk and is still the cheaper way to a rare. */
function expertBetter(cat: CraftCatalog): void {
  const setup: Setup = {
    keys: [KEYS[0]!, { ...KEYS[1]!, minTier: 20 }], start: { kind: "magic", mods: [TOP], priceDiv: 5000 },
    prices: { ...PRICES, regal: 2000, "greater-essence-of-abrasion": 2000, "greater-essence-of-haste": 0.01 },
  };
  const [slip, base] = score(cat, [{ do: "essence", materials: ["Greater Essence of Haste"], rarity: "magic", mods: [TOP], open: [0, 1] }, { do: "buy a base", rarity: "white" }], setup).decisions;
  const { row } = scored(slip!);
  assert.ok(row.verdict.kind === "differ" && row.compared!.gap < 0, "cheaper for the expert is not agreement");
  assert.ok(row.notes.some((n) => /expert cheaper/.test(n)));
  assert.equal(scored(base!).row.verdict.kind, "differ", "another base than the case bought");
}

/** Where the goal needs something without a price, the engine's upper bound is no cost to compare with. */
function noPricedWay(cat: CraftCatalog): void {
  const keys = [KEYS[0]!, { text: "+2 to Level of all Attack Skills", side: "suffix" }];
  const slam: Move = { do: "exalt", materials: ["Greater Exalted Orb"], mods: [TOP], open: [2, 3] };
  const at = (prices: Readonly<Record<string, number>>): GoalCaseScore => score(cat, [slam], { keys, prices });
  const none = at(PRICES);
  const { verdict } = scored(none.decisions[0]!).row;
  assert.ok(verdict.kind === "unscorable" && /no priced way from a base/.test(verdict.why) && /Perfect Essence of Battle/.test(verdict.why), "only a Perfect Essence writes it, and it has no price");
  assert.equal(none.route, null, "and no bill is made up");
  assert.notEqual(scored(at({ ...PRICES, "perfect-essence-of-battle": 5 }).decisions[0]!).row.verdict.kind, "unscorable", "with a price it is compared");
}

function illegalIsFirst(cat: CraftCatalog): void {
  const made = resultOf(score(cat, BY_THE_ODDS));
  const bad: CaseResult = { ...made, rows: made.rows.map((r, i) => (i === 0 ? { ...r, illegal: "made up: exalt on a magic item" } : r)) };
  assert.equal(judgeBar([bad]).criteria.find((c) => /illegal/.test(c.name))!.status, "fail");
  const text = summaryText([bad], []);
  assert.ok(text.indexOf("ILLEGAL ENGINE MOVES (1)") >= 0 && text.indexOf("ILLEGAL ENGINE MOVES") < text.indexOf("Cases scored"), "listed first");
  assert.match(text, /RESULT: NOT PASSED/);
  const twice = tally([made, made]);
  assert.equal(twice.counted.length + twice.duplicates.length, 2 * made.rows.filter((r) => r.verdict.kind === "agree" || r.verdict.kind === "differ").length);
  assert.equal(twice.counted.length, tally([made]).counted.length, "the same item and choice counts once");
}

export function runGoalScoreCases(cat: CraftCatalog): void {
  const essence: Move = { do: "craft it to rare", materials: ["Greater Essence of Abrasion"], rarity: "magic", mods: [TOP], open: [0, 1] };
  const slam: Move = { do: "fill the last prefix", materials: ["Perfect Exalted Orb"], mods: [TOP, ...junk("suffix", 3)], open: [2, 0] };
  const dearer = { ...PRICES, "perfect-exalted-orb": 8, "greater-essence-of-abrasion": 0.05 };
  const [same, dear, done, vague] = score(cat, [essence, slam, { do: "sell it", mods: [TOP, FLAT, ...junk("suffix", 3)], open: [1, 0] }, { do: "think", mods: [TOP] }], { prices: dearer }).decisions;
  assert.deepEqual(scored(same!).row.verdict, { kind: "agree", how: "same action" }, "the essence writes the missing mod");
  const { row, play } = scored(dear!);
  assert.ok(row.verdict.kind === "differ" && row.compared!.gap > 1, "an orb of 8 div against a cheap one");
  assert.ok("sale" in done!, "selling is judged by sale prices");
  assert.equal(scored(vague!).row.verdict.kind, "unscorable");
  // both choices played on real items show the same gap
  const [engine, expert] = [play!.engineId, play!.expertId].map((id, i) => playChoice(cat, play!, id, RATE, 5_000, 41 + i));
  const planned = row.compared!.gap;
  assert.ok(Math.abs(expert!.cost - engine!.cost - planned) < 0.03 * planned + 3 * (expert!.error + engine!.error), "the simulator confirms the difference");
  // the same orb was cheap when the case was made: then it was not a mistake
  const cheap = { ...slam, cost: 0.05 };
  assert.deepEqual([...statedPrices(caseOf([cheap]), testPrices(dearer)).keys()], ["perfect-exalted-orb"]);
  const then = scored(score(cat, [cheap], { prices: dearer }).decisions[0]!).row;
  assert.ok(then.verdict.kind === "agree" && then.stated.includes("perfect-exalted-orb"), "judged at the price the case states");
  weightsDecide(cat);
  expertBetter(cat);
  noPricedWay(cat);
  illegalIsFirst(cat);
}
