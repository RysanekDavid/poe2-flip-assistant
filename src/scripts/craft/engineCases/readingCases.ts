import assert from "node:assert/strict";
import { caseGoal, type CaseGoal } from "../../../core/craft/engine/corpus/caseGoal";
import { expertMove } from "../../../core/craft/engine/corpus/expertAction";
import type { GoalRead } from "../../../core/craft/engine/corpus/goalReading";
import { parseCase, type CraftCase } from "../../../core/craft/engine/corpus/schema";
import { actingOn } from "../../../core/craft/engine/corpus/score";
import { readGoal, type GoalReading } from "../../../core/craft/engine/corpus/scoreGoal";
import type { StartOption } from "../../../core/craft/engine/plan";
import { makeState } from "../../../core/craft/engine/state";
import type { CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { priced, syntheticWeights, testPrices } from "./fixtures";

/** What the scorer makes of a case's words, on made-up cases. Nothing here is solved. */

const BASE = "Warmonger Bow";
const PRICES = { transmute: 0.001, aug: 0.001, annul: 0.3, exalted: 0.05, regal: 0.05, "greater-exalted-orb": 0.2, "perfect-exalted-orb": 3, "greater-essence-of-abrasion": 3, "sanguine-iron": 1 };

const PERCENT = { text: "#% increased Physical Damage", side: "prefix", minTier: 2 };
const FLAT = { text: "Adds # to # Physical Damage", side: "prefix", minTier: 3 };
const HYBRID = { text: "#% increased Physical Damage / +# to Accuracy Rating", side: "prefix", minTier: 3 };
const FIRE = { text: "Adds # to # Fire Damage", side: "prefix", minTier: 3 };
const SPEED = { text: "#% increased Attack Speed", side: "suffix", minTier: 3 };
const CRIT = { text: "#% increased Critical Hit Chance", side: "suffix", minTier: 3 };
const CRIT_DAMAGE = { text: "+#% to Critical Damage Bonus", side: "suffix", minTier: 3 };
const ARROWS = { text: "+# to Level of all Projectile Skills", side: "suffix", minTier: 3 };

const TOP = { text: "175% increased Physical Damage", side: "prefix", tier: 1, kind: "explicit", wanted: true };

interface Step {
  do: string;
  materials?: string[];
  omens?: string[];
  rarity?: string;
  mods?: object[];
  open?: [number | null, number | null];
}

interface Said {
  keys: object[];
  accepted?: object[];
  rules?: string[];
  start?: object;
  steps?: readonly Step[];
}

const caseOf = (s: Said): CraftCase => parseCase({
  videoId: "made-up", itemClass: "Bows", base: BASE, ilvl: 82, start: s.start ?? null,
  target: { keyMods: s.keys, acceptedSideMods: s.accepted ?? [] }, generalRules: (s.rules ?? []).map((rule) => ({ rule })),
  decisions: (s.steps ?? []).map((m, i) => ({
    n: i + 1, t: "0:01",
    state: { rarity: m.rarity ?? "rare", mods: m.mods ?? [], openPrefix: m.open?.[0] ?? null, openSuffix: m.open?.[1] ?? null, otherState: null },
    action: { do: m.do, materials: m.materials ?? [], omens: m.omens ?? [], side: null },
  })),
}, "made-up");

function goalOf(cat: CraftCatalog, s: Said): CaseGoal {
  const made = caseGoal(cat, caseOf(s), BASE, 82);
  assert.ok("goal" in made, "the case states a goal");
  return made;
}

const wishes = (g: CaseGoal, side: string): Array<[number, number]> => g.goal.wanted.filter((w) => w.side === side).map((w) => [w.anyOf.length, w.count ?? 1]);

/** An accepted mod is welcome beside the key mods. It is needed only where the case says so, and replaces a key mod only for want of room. */
function sideMods(cat: CraftCatalog): void {
  const welcome = goalOf(cat, { keys: [PERCENT, SPEED], accepted: [CRIT, CRIT_DAMAGE] });
  assert.deepEqual(wishes(welcome, "suffix"), [[1, 1]], "accepted does not mean needed");
  assert.equal(welcome.goal.enough, 2);
  assert.ok(welcome.notes.some((n) => /welcome, not needed/.test(n)), "and the report says so");
  const needed = goalOf(cat, { keys: [PERCENT, SPEED], accepted: [CRIT, CRIT_DAMAGE], rules: ["The bow counts as finished with two good suffixes"] });
  assert.deepEqual(wishes(needed, "suffix"), [[1, 1], [2, 1]], "the case itself asks for a second one");
  assert.ok(needed.derived.some((n) => /general rule/.test(n)), "a rule is not the target block: the goal is a derived one");
  assert.deepEqual(wishes(goalOf(cat, { keys: [PERCENT, SPEED], accepted: [FIRE], rules: ["finished with two good suffixes"] }), "prefix"), [[1, 1]], "a rule about suffixes says nothing about prefixes");
  assert.deepEqual(wishes(goalOf(cat, { keys: [PERCENT, FLAT], accepted: [FIRE] }), "prefix"), [[1, 1], [1, 1]], "with a slot free fire damage does not replace a key mod");
  assert.deepEqual(wishes(goalOf(cat, { keys: [PERCENT, FLAT, HYBRID], accepted: [FIRE] }), "prefix"), [[1, 1], [1, 1], [2, 1]], "with none free it can only come instead of one");
}

/** Four key suffixes are four wishes: a rune opens the slot. */
function fourSuffixes(cat: CraftCatalog): void {
  const all = goalOf(cat, { keys: [PERCENT, SPEED, CRIT, CRIT_DAMAGE, ARROWS] });
  assert.ok(all.goal.enough === 5 && all.goal.wanted.every((w) => w.required), "none of the four may be left out");
}

function readingOf(cat: CraftCatalog, s: Said, market: readonly StartOption[] = []): GoalReading {
  const made = readGoal({ cat, weights: syntheticWeights(cat, "Bows", BASE), prices: testPrices(PRICES), stateCap: 250_000, timePrice: 0, base: BASE, marketStarts: () => market }, caseOf(s));
  assert.ok("read" in made, "the case can be read");
  return made;
}

/** After the rune the item goes on being scored. */
function afterTheRune(cat: CraftCatalog): void {
  const junk = { text: "unnamed", side: "suffix", tier: null, kind: "explicit", wanted: false };
  const { read } = readingOf(cat, { keys: [PERCENT, FLAT], steps: [
    { do: "open a fourth suffix", materials: ["Serle's Triumph"], mods: [TOP, junk, junk, junk], open: [2, 0] },
    { do: "fill it", materials: ["Greater Exalted Orb"], mods: [TOP, junk, junk, junk], open: [2, 1] },
  ] });
  assert.equal(read[1]!.kind, "compare", "a fourth suffix is no reason to leave a decision out");
}

/** What the buying decision says is on the base is on it, and the same base for more money is no rival. */
function ownBase(cat: CraftCatalog): void {
  const start = { kind: "magic", mods: [TOP], priceDiv: 5 };
  const bought = (mods: object[]): Said => ({ keys: [PERCENT, SPEED], start, steps: [{ do: "buy base", rarity: "magic", mods }] });
  const market = (price: number): StartOption[] => [{ id: "magic", label: "magic", ilvl: 82, state: makeState({ rarity: "M", prefix: ["np1"], suffix: ["ns1"] }), price: priced(price) }];
  const suffixes = (s: Said): readonly string[] => readingOf(cat, s).bases[0]!.state.suffix.tokens;
  assert.deepEqual(suffixes(bought([TOP])), ["ns1"], "nobody names it: taken as dead");
  const named = suffixes(bought([TOP, { ...SPEED, tier: 1, kind: "explicit", wanted: true }]));
  assert.ok(named.length === 1 && named[0] !== "ns1", "named as wanted by the case");
  assert.equal(readingOf(cat, bought([TOP]), market(9)).bases.length, 1, "worse and dearer: nothing to choose against");
  assert.equal(readingOf(cat, bought([TOP]), market(1)).bases.length, 2, "worse and cheaper is a choice");
}

/** A look at the item, a rune or a refusal is no way out while the case crafts on with the same item. */
function noWayOut(): void {
  const item = { mods: [TOP], open: [2, 3] as [number, number] };
  const iron: Step = { do: "forgemark the dead suffix", materials: ["Sanguine Iron"] };
  const actsAt = (...steps: Step[]): number => {
    const c = caseOf({ keys: [PERCENT], steps });
    return actingOn(c, c.decisions[0]!).n;
  };
  const looks: readonly Step[] = [{ do: "price check" }, { do: "divine", materials: ["Divine Orb"] }, { do: "don't use a forgemark iron" }];
  for (const look of looks) {
    assert.equal(actsAt({ ...look, ...item }, { ...iron, ...item }), 2, `"${look.do}": what follows on the same item is the choice`);
    assert.equal(actsAt({ ...look, ...item }, { ...iron, mods: [TOP], open: [2, 2] }), 1, `"${look.do}": another item says nothing`);
    assert.equal(actsAt({ ...look, open: [0, 0] }, { ...iron, open: [0, 0] }), 1, `"${look.do}": two items nobody described are not the same one`);
  }
  assert.equal(actsAt({ do: "sell it", ...item }), 1);
  const refusal = expertMove(caseOf({ keys: [PERCENT], steps: [{ do: "don't use a forgemark iron", ...item }] }).decisions[0]!);
  assert.equal(refusal.kind, "go-on", "a refusal is neither a sale nor a stop");
}

/** "Keep annulling" names the orb, though no material is listed. */
function namedInText(): void {
  const move = (text: string) => expertMove(caseOf({ keys: [PERCENT], steps: [{ do: text }] }).decisions[0]!);
  assert.deepEqual(move("keep annulling"), { kind: "action", id: "annul.plain", omens: [] });
  assert.equal(move("think about annulling").kind, "other", "only where it is what is done");
}

/** Prefixes are the damage: where nobody names them, a wanted suffix does not make the item known. */
function unknownDamage(cat: CraftCatalog): void {
  const speed = { ...SPEED, tier: 1, kind: "explicit", wanted: true };
  const exalt = { do: "exalt", materials: ["Greater Exalted Orb"] };
  const read = (step: Step): GoalRead => readingOf(cat, { keys: [PERCENT, FLAT, SPEED], steps: [step] }).read[0]!;
  const unknown = read({ ...exalt, mods: [speed], open: [0, 2] });
  assert.ok(unknown.kind === "unscorable" && /damage mods are not all named/.test(unknown.why), "three prefixes nobody named");
  assert.equal(read({ ...exalt, mods: [speed], open: [3, 2] }).kind, "compare", "no prefix at all is known");
  assert.equal(read({ ...exalt, mods: [TOP, speed], open: [1, 0] }).kind, "compare", "junk beside a named damage prefix");
}

export function runReadingCases(cat: CraftCatalog): void {
  sideMods(cat);
  fourSuffixes(cat);
  afterTheRune(cat);
  ownBase(cat);
  noWayOut();
  namedInText();
  unknownDamage(cat);
}
