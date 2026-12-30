import assert from "node:assert/strict";
import { createActionCtx, WIDE_SCOPE } from "../../../core/craft/engine/actions";
import { expertMove } from "../../../core/craft/engine/corpus/expertAction";
import { refusalOf } from "../../../core/craft/engine/corpus/legality";
import { matchMove, type Match } from "../../../core/craft/engine/corpus/matchMove";
import { replayStates, type ReplayedMod } from "../../../core/craft/engine/corpus/replay";
import { judgeReroll } from "../../../core/craft/engine/corpus/reveal";
import type { Row } from "../../../core/craft/engine/corpus/row";
import { isTie } from "../../../core/craft/engine/corpus/rules";
import { parseCase, type CraftCase } from "../../../core/craft/engine/corpus/schema";
import { statedPrices } from "../../../core/craft/engine/corpus/statedPrices";
import { scoreCase, type ScoreInput } from "../../../core/craft/engine/corpus/score";
import { buildWorld, type PlanInput } from "../../../core/craft/engine/plan";
import { amountOf, resultValuer } from "../../../core/craft/engine/prices";
import { PESSIMISTIC_RULES } from "../../../core/craft/engine/ruleOptions";
import { isUnrevealed, makeState } from "../../../core/craft/engine/state";
import type { EngineState } from "../../../core/craft/engine/types";
import { physicalBow } from "../../../core/craft/targets/physicalBow";
import type { AffixSide, CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import { priced, syntheticWeights, testPrices, unpriced } from "./fixtures";

/** Reading and scoring expert cases, on made-up ones. Review finding 8: agreement must be real. */

interface Made {
  do: string;
  materials?: string[];
  omens?: string[];
  side?: AffixSide;
  mods?: object[];
  rarity?: string;
  openSuffix?: number;
  openPrefix?: number;
}

const TOP = { text: "175% increased Physical Damage", side: "prefix", tier: 1, kind: "explicit", wanted: true };
const FLAT = { text: "Adds 20 to 40 Physical Damage", side: "prefix", tier: 1, kind: "explicit", wanted: true };

const caseOf = (made: readonly Made[]): CraftCase => parseCase({
  videoId: "made-up", itemClass: "Bows", base: "Warmonger Bow", ilvl: 82,
  decisions: made.map((s, i) => ({
    n: i + 1, t: "0:01",
    state: { rarity: s.rarity ?? "magic", mods: s.mods ?? [TOP], openPrefix: s.openPrefix ?? 0, openSuffix: s.openSuffix ?? 1, otherState: null },
    action: { do: s.do, materials: s.materials ?? [], omens: s.omens ?? [], side: s.side ?? null },
  })),
}, "made-up");

const ESSENCE = "Greater Essence of Abrasion";
const PRICES = { "greater-essence-of-abrasion": 5, exalt: 0.1, "greater-exalted-orb": 0.2, "omen-of-sinistral-exaltation": 3, "omen-of-dextral-exaltation": 3, "sanguine-iron": 1, "ancient-jawbone": 1, "preserved-jawbone": 1, annul: 0.1 };

const inputOf = (cat: CraftCatalog): ScoreInput => {
  const spec = physicalBow();
  return { cat, spec, weights: syntheticWeights(cat, spec.itemClass, spec.base), prices: testPrices(PRICES) };
};

/** Finished damage sells for `value`, or for nobody knows what. */
function score(cat: CraftCatalog, made: readonly Made[], value: number | null): readonly Row[] {
  const input = inputOf(cat);
  const at = (v: number | null): PlanInput["valuer"] => () => resultValuer(input.spec, (id) => (id === "damage" && v != null ? priced(v) : unpriced(id)));
  return scoreCase(cat, input, { case: caseOf(made), valuer: at(value), ends: [] }).rows;
}

function agreement(cat: CraftCatalog): void {
  assert.throws(() => parseCase({ videoId: "x" }, "broken"), /broken is malformed/);
  const essence: Made = { do: "craft it to rare", materials: [ESSENCE] };
  const [first, second] = score(cat, [essence, { do: "think about it" }], 50);
  assert.deepEqual(first!.verdict, { kind: "agree", how: "same action" }, "the essence is the only way to a sale");
  assert.equal(first!.expert.id, "essence.greater-essence-of-abrasion");
  assert.equal(second!.verdict.kind, "unscorable", "no currency use, no comparison");
}

/** What nobody has priced can't make two choices equal. */
function unknownIsNotAgreement(cat: CraftCatalog): void {
  const cheap = score(cat, [{ do: "craft it to rare", materials: [ESSENCE] }], null)[0]!;
  assert.equal(cheap.verdict.kind, "unscorable", "with no sale price every cheap action would look right");
  assert.ok(cheap.engine, "the engine's choice is still said");
  const sells = score(cat, [{ do: "sell it" }], 50)[0]!;
  assert.ok(sells.verdict.kind === "unscorable" && /sells for/.test(sells.verdict.why), "selling an item nobody priced");
}

/** Damage alone sells for the first number, with attack speed for the second. */
const steps = (damage: number, useful: number): PlanInput["valuer"] => () => resultValuer(physicalBow(), (id) => priced(id === "damage" ? damage : useful));

/** A gap that closes at one end of the measured prices is a difference still, and says so. */
function gapAgainstPrices(cat: CraftCatalog): void {
  const sells: Made = { do: "sell it", rarity: "rare", mods: [TOP, FLAT], openPrefix: 1, openSuffix: 3 };
  const run = (ends: ReadonlyArray<PlanInput["valuer"]>): Row => scoreCase(cat, inputOf(cat), { case: caseOf([sells]), valuer: steps(10, 200), ends }).rows[0]!;
  const sure = run([steps(8, 150), steps(12, 250)]);
  assert.ok(sure.verdict.kind === "differ" && sure.compared!.gap > 0.5 && sure.notes.every((n) => !/asking prices/.test(n)), "crafting on pays more at either end");
  const open = run([steps(10, 10), steps(12, 250)]);
  assert.ok(open.verdict.kind === "differ" && open.notes.some((n) => /asking prices/.test(n)), "at one end it does not");
}

/** Revealing before anything else is a choice where something else can be done, and paying for a second set is another. */
function revealsApart(cat: CraftCatalog): void {
  const hidden = { text: "Unrevealed modifier", side: "suffix", tier: null, kind: "desecrated", wanted: null };
  // no slot open: with one, a slam before the reveal is a move of its own
  const reveals: Made = { do: "reveal the mod", rarity: "rare", mods: [TOP, FLAT, hidden], openPrefix: 0, openSuffix: 0 };
  const [scored] = scoreCase(cat, inputOf(cat), { case: caseOf([reveals]), valuer: steps(10, 200), ends: [] }).rows;
  assert.deepEqual(scored!.verdict, { kind: "agree", how: "same action" }, "an Annulment or an iron could come first");
  assert.ok(scored!.expert.id === "reveal" && scored!.notes.some((n) => /does not say whether a reroll/.test(n)), "and nothing is claimed about the reroll");
  const reroll = { share: 0.5, withIt: 20, without: 10, alone: true };
  const judged = (expert: boolean | null, share = 0.5) => judgeReroll({ ...reroll, share }, expert, (v) => v);
  assert.equal(judged(null).verdict.kind, "forced", "nothing else could be done");
  assert.equal(judged(true).verdict.kind, "agree");
  assert.equal(judged(true, 0).verdict.kind, "differ", "the engine never rerolls, the expert paid for it");
  const takes = judged(false);
  assert.ok(takes.verdict.kind === "differ" && takes.compared!.gap === 10, "the engine would reroll");
}

/** A tie is close both as a share and in money, whichever side is asked first. */
function ties(): void {
  for (const [a, b, tie] of [[10, 10.4, true], [100, 104, false], [1, 1.06, false], [1, 1.04, true], [-10, -10.4, true]] as const) {
    assert.equal(isTie(a, b), tie, `${a} and ${b}`);
    assert.equal(isTie(b, a), tie, `${b} and ${a}`);
  }
}

/** What the case did earlier still shows on the item, though no later step lists it. */
function history(cat: CraftCatalog): void {
  const target = buildWorld({ ...inputOf(cat), starts: [] }).ctx.target;
  const rare = { rarity: "rare", mods: [TOP, FLAT], openPrefix: 0, openSuffix: 2 };
  const bone: Made = { do: "use a bone", materials: ["Ancient Jawbone"], omens: ["Omen of Sinistral Necromancy"] };
  const c = caseOf([{ do: "craft it to rare", materials: [ESSENCE] }, { ...bone, ...rare, openPrefix: 1 }, { do: "annul", materials: ["Orb of Annulment"], ...rare }]);
  const read = replayStates(cat, target, c, c.decisions[2]!);
  assert.ok(!("unscorable" in read) && read.every((r) => r.state.prefix.tokens.some(isUnrevealed)), "the bone's prefix is still to reveal");
  const held = caseOf([{ do: "craft it to rare", materials: [ESSENCE] }, { do: "exalt", materials: ["Exalted Orb"], rarity: "rare", mods: [TOP, FLAT], openPrefix: 1, openSuffix: 3 }, { do: "reveal", side: "prefix", ...rare }]);
  const revealed = replayStates(cat, target, held, held.decisions[2]!);
  assert.ok(!("unscorable" in revealed) && revealed.every((r) => r.state.prefix.tokens.some(isUnrevealed)), "a reveal needs something to reveal");
}

/** A move the game refuses is caught, whoever made it. */
function illegalMoves(cat: CraftCatalog): void {
  const target = buildWorld({ ...inputOf(cat), starts: [] }).ctx.target;
  const magic = makeState({ rarity: "M", prefix: ["pp1"] });
  const full = makeState({ rarity: "R", prefix: ["pp1", "ns1", "ns1"], suffix: ["as", "ns1", "ns1"] });
  const illegal: ReadonlyArray<[EngineState, string]> = [[magic, "exalt.base"], [magic, "annul.light"], [magic, "bone.a"], [full, "exalt.base"], [full, "regal.base"], [full, "essence.greater-essence-of-abrasion"], [full, "reveal"], [full, "transmute.base"]];
  for (const [state, id] of illegal) assert.ok(refusalOf(target, state, id), `${id} is refused`);
  assert.equal(refusalOf(target, magic, "regal.base"), null);
  assert.equal(refusalOf(target, full, "annul.plain"), null);
}

/** A price for a whole kit is not charged to one item of it. */
function kitPrice(): void {
  const made = caseOf([{ do: "repair it", materials: ["Perfect Exalted Orb"] }]);
  const covers = { materials: ["Orb of Annulment", "Perfect Exalted Orb"], evidence: "made up" };
  const c: CraftCase = { ...made, decisions: [{ ...made.decisions[0]!, statedCostDiv: 10, statedCostCovers: covers }] };
  const today = testPrices({ annul: 0.3, "perfect-exalted-orb": 3 });
  const stated = statedPrices(c, today);
  assert.deepEqual([...stated.keys()], ["perfect-exalted-orb"]);
  assert.equal(amountOf(stated.get("perfect-exalted-orb")!), 9.7);
}

function match(cat: CraftCatalog, state: EngineState, step: Made, mods: readonly ReplayedMod[] = []): Match {
  const input = inputOf(cat);
  const ctx = createActionCtx(buildWorld({ ...input, starts: [] }).ctx.target, PESSIMISTIC_RULES, WIDE_SCOPE);
  const [decision] = caseOf([step]).decisions;
  const move = expertMove(decision!);
  assert.equal(move.kind, "action", step.do);
  return matchMove({ ctx, prices: input.prices, state, mods, decision: decision! }, move as Extract<typeof move, { kind: "action" }>);
}

/** An omen is part of the action, or paid for without an effect, or the two can't be compared. */
function omensCount(cat: CraftCatalog): void {
  const exalt = (omen: string): Made => ({ do: "exalt", materials: ["Greater Exalted Orb"], omens: [omen] });
  const bothOpen = makeState({ rarity: "R", prefix: ["pp1"], suffix: ["ns1"] });
  const used = match(cat, bothOpen, exalt("Omen of Dextral Exaltation"));
  assert.ok(used.kind === "found" && used.action.id === "exalt.greater+dextral" && used.wasted === 0, "the omen is in the action");
  const suffixesFull = makeState({ rarity: "R", prefix: ["pp1"], suffix: ["ns1", "ns1", "as"] });
  const wasted = match(cat, suffixesFull, exalt("Omen of Sinistral Exaltation"));
  assert.ok(wasted.kind === "found" && (wasted.action.id.includes("sinistral") ? wasted.wasted === 0 : wasted.wasted === 3), "without an effect it is still paid for");
  const stray = expertMove(caseOf([{ do: "exalt", materials: ["Greater Exalted Orb"], omens: ["Omen of Whittling"] }]).decisions[0]!);
  assert.ok(stray.kind === "other" && /none of the currencies/.test(stray.why), "an omen for another currency is not dropped");
  const light = match(cat, bothOpen, { do: "annul", materials: ["Orb of Annulment"], omens: ["Omen of Light"] });
  assert.equal(light.kind, "unclear", "no desecrated mod to take: not matched to a plain Annulment");
}

/** A mark is matched on the mod the expert marked, never on the one the engine would like. */
function markSlot(cat: CraftCatalog): void {
  const state = makeState({ rarity: "R", prefix: ["pp1", "fp"], suffix: ["as", "ns1"] });
  const mark: Made = { do: "mark it", materials: ["Sanguine Iron"] };
  assert.equal(match(cat, state, mark).kind, "unclear", "the case names no side");
  assert.equal(match(cat, state, { ...mark, side: "suffix" }).kind, "unclear", "two mods on that side, none called dead");
  const dead = match(cat, state, { ...mark, side: "suffix" }, [{ text: "dead", side: "suffix", token: "ns1", wanted: false }]);
  assert.ok(dead.kind === "found" && dead.action.id === "mark.35.suffix.ns1", "the dead one");
  const only = match(cat, makeState({ rarity: "R", prefix: ["pp1"], suffix: ["ns1"] }), { ...mark, side: "prefix" });
  assert.ok(only.kind === "found" && only.action.id === "mark.35.prefix.pp1", "even when the mark is a mistake");
}

export function runCorpusCases(cat: CraftCatalog): void {
  agreement(cat);
  unknownIsNotAgreement(cat);
  gapAgainstPrices(cat);
  revealsApart(cat);
  ties();
  history(cat);
  illegalMoves(cat);
  kitPrice();
  omensCount(cat);
  markSlot(cat);
}
