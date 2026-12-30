/* What a line may say of blocking, the name of a blocked mod, and the bow the headline quotes. Called
 * by testCraftPlanPage; no figure here comes from the market. */
import assert from "node:assert/strict";
import { answerOf } from "../components/craft/plan/answerModel";
import { adviceOf, unaskedText, type Buying } from "../components/craft/plan/buyingModel";
import { blockedName, withBlockedNames } from "../components/craft/plan/blockedNames";
import { resultRows } from "../components/craft/plan/resultModel";
import { saferNeeds } from "../components/craft/plan/riskModel";
import { contextOf } from "../components/craft/plan/docItemView";
import { choicesOf, textsOf } from "../components/craft/plan/follow/walkText";
import type { DocStep, PlanDocument } from "../core/craft/engine/planDocument";
import { goalDocument, item, mod, start, STEPS } from "./craftPlanFixture";

const blocker = mod("unwanted prefix", "prefix", { wanted: false, blocks: "flat Physical Damage" });
const harmless = mod("unwanted prefix", "prefix", { wanted: false });

/** One use that adds a prefix: a harmless one or a blocker, each to the situation the rule names. */
function linesWith(plainRule: string, items = 3): string[] {
  const before = item("rare", [harmless]);
  const target = (id: string, rule: string, mods = [harmless, harmless]): DocStep => ({ ...STEPS[2]!, id, group: { rule, items, shownShare: 0.5 }, item: item("rare", mods) });
  const plain = target("plain", plainRule);
  const blocked = target("blocked", "Rare with no wanted mod; one unwanted prefix and one unwanted prefix in the way of a wanted one", [harmless, blocker]);
  const step: DocStep = {
    ...STEPS[1]!,
    id: "from",
    item: before,
    group: { rule: "Rare with no wanted mod; one unwanted prefix", items: 3, shownShare: 0.5 },
    outcomes: [plain, blocked].map((t) => ({ chance: 0.5, item: t.item, next: { stepId: t.id, label: t.id, stop: null } })),
    leads: [plain, blocked].map((t) => ({ chance: 0.5, when: t.group!.rule, next: { stepId: t.id, label: t.id, stop: null } })),
  };
  const byId = new Map([step, plain, blocked].map((s) => [s.id, s]));
  return choicesOf(step, resultRows(step, byId, contextOf(goalDocument(), goalDocument().starts[0]!))).map((c) => textsOf(c).join(" "));
}

function testBlockingOnlyWhereTheRuleSays(): void {
  const open = linesWith("Rare with no wanted mod; two unwanted prefixes");
  assert.doesNotMatch(open[0]!, /blocking no wanted mod/, "the rule lets a blocker in, so the line does not rule one out");
  assert.match(open[1]!, /in the way of a wanted one/);
  assert.doesNotMatch(open[1]!, /flat phys/, "which mod it keeps out is one item's, not the line's");
  const closed = linesWith("Rare with no wanted mod; two unwanted prefixes; no other one in the way");
  assert.match(closed[0]!, /blocking no wanted mod/);
}

const tiers = (first: number, low: number, high: number) => ({ modId: `p${first}`, text: `(${low}-${high})% increased Physical Damage`, name: "x", level: 1, tier: first });
const roll = (tier: number) => ({ modId: `f${tier}`, text: "Adds (1-2) to (3-4) Physical Damage", name: "y", level: 1, tier });

function ladder(): PlanDocument {
  const base = goalDocument();
  const wanted = [
    { label: "170-179% Physical Damage", side: "prefix" as const, options: [tiers(1, 170, 179)] },
    { label: "110-134% Physical Damage", side: "prefix" as const, options: [tiers(4, 110, 134)] },
    { label: "flat Physical Damage, best tier", side: "prefix" as const, options: [roll(1)] },
    { label: "flat Physical Damage, second or third tier", side: "prefix" as const, options: [roll(2), roll(3)] },
    { label: "plain Attack Speed", side: "suffix" as const, options: [] },
  ];
  return { ...base, goal: { ...base.goal, wanted } };
}

function testBlockedByItsLowestTier(): void {
  const doc = ladder();
  assert.equal(blockedName(doc, "170-179% Physical Damage"), "110%+ Physical Damage");
  assert.equal(blockedName(doc, "flat Physical Damage, best tier"), "flat Physical Damage, tier 3 or better");
  assert.equal(blockedName(doc, "plain Attack Speed"), "plain Attack Speed");
  const rule = 'rare: a prefix that blocks "170-179% Physical Damage"';
  const step: DocStep = { ...STEPS[1]!, item: item("rare", [mod("unwanted prefix", "prefix", { wanted: false, blocks: "170-179% Physical Damage" })]), group: { rule, items: 1, shownShare: 1 } };
  const named = withBlockedNames({ ...doc, plan: { ...doc.plan!, steps: [step] } }).plan!.steps[0]!;
  assert.equal(named.group!.rule, 'rare: a prefix that blocks "110%+ Physical Damage"');
  assert.equal(named.item.mods[0]!.kind === "mod" && named.item.mods[0]!.blocks, "110%+ Physical Damage");
}

function testHeadlineQuotesTheReason(): void {
  const base = goalDocument();
  const ask = (value: number) => ({ value, low: value, high: value, from: [] });
  const buying: Buying = { decision: "buy", text: "x", finishedDps: { typical: 400, low: 350, high: 500 }, craftCost: 17, worthPaying: 17, same: ask(9), floor: null, missing: [], stronger: { ...ask(14), beats: 0.8, notAsked: ["plain Attack Speed"] } };
  const doc: PlanDocument = { ...base, buying, verdict: { ...base.verdict, kind: "buy" } };
  assert.match(answerOf(doc, null).headline, /buy one like it for about 9 div/);
  assert.match(adviceOf(doc, null)!.text, /one like it is asked at 9 div/);
  assert.equal(unaskedText(doc, null), null, "the other bow's price is not the one to check");
  const dear: PlanDocument = { ...doc, buying: { ...buying, same: ask(30) } };
  assert.match(answerOf(dear, null).headline, /buy a stronger one for about 14 div/);
  assert.match(unaskedText(dear, null)!, /14 div/);
}

function testSaferSaysWhatItTakes(): void {
  const money = (eightInTen: number) => ({ mean: 1, eightInTen });
  const mine = start("a", "a", { basesPerSale: 2.2, secondsPerItem: 240, moneyNeeded: money(3.1) });
  const safer = start("b", "b", { basesPerSale: 160, secondsPerItem: 3840, moneyNeeded: money(5.6) });
  assert.equal(saferNeeds(safer, mine, null), "Per sale it takes about 160 bases, 64 minutes and 5.6 div to bring (enough 8 times in 10), against about 2.2 bases, 4 minutes and 3.1 div to bring for this plan.");
  const bare = { ...safer, basesPerSale: undefined, secondsPerItem: undefined, moneyNeeded: null };
  assert.equal(saferNeeds(bare, mine, null), null);
}

export function testBlockedWording(): void {
  testBlockingOnlyWhereTheRuleSays();
  testBlockedByItsLowestTier();
  testHeadlineQuotesTheReason();
  testSaferSaysWhatItTakes();
}
