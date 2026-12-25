/* "My item, what now?": each intent, what is at risk, the lines that cannot be tapped, the reasons
 * when nothing serves, rule coverage and the markup. Items are rendered from the real catalog. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "../markupKit";
import type { CraftBudget } from "../../components/craft/cost/useCraftBudget";
import { intentMoves, lineBlockReason, modLines, type Intent, type IntentResult } from "../../core/tools/craftmoves/intent";
import { moveEffect } from "../../core/tools/craftmoves/intentEffects";
import { ALL_RULES } from "../../core/tools/craftmoves/rules";
import type { CraftCatalog } from "../../core/tools/craftmoves/catalog";
import type { CraftMovesResponse } from "../../lib/tools/craftMovesContract";
import { resolveBudget } from "../../lib/craftBudget";
import { itemText, RING, ringDesecratedSuffix, ringLines, renderFamily } from "./craftMovesFixtures";

const { ItemIntentCard } = require("../../components/craft/moves/ItemIntentCard") as typeof import("../../components/craft/moves/ItemIntentCard");
const { IntentMoves, intentHint } = require("../../components/craft/moves/IntentMoves") as typeof import("../../components/craft/moves/IntentMoves");

const PREFIXES = ["IncreasedLife", "IncreasedMana", "PhysicalDamage"];
const SUFFIXES = ["FireResistance", "ColdResistance", "LightningResistance"];

type Respond = (lines: string[], rarity?: "Magic" | "Rare", extra?: string[]) => CraftMovesResponse;

const none: ReadonlySet<string> = new Set();
const run = (r: CraftMovesResponse, intent: Intent, kept = none): IntentResult =>
  intentMoves({ state: r.state, moves: r.moves, blocked: r.blocked, intent, kept });
const ids = (res: IntentResult): string[] => res.options.map((o) => o.move.id);
const keyOf = (r: CraftMovesResponse, text: RegExp): string => {
  const line = modLines(r.state).find((l) => text.test(l.text));
  assert.ok(line, `no line matching ${text} in ${modLines(r.state).map((l) => l.text).join(" | ")}`);
  return line.key;
};

function testEffectCoverage(): void {
  for (const rule of ALL_RULES) assert.doesNotThrow(() => moveEffect(rule.id), rule.id);
  assert.throws(() => moveEffect("omen-of-nothing"), /no effect entry/);
}

function testFill(cat: CraftCatalog, respond: Respond): void {
  const open = respond(ringLines(cat, ["IncreasedLife"], ["FireResistance"]));
  const prefix = run(open, { kind: "fill", side: "prefix" });
  const found = ids(prefix);
  for (const id of ["exalt", "omen-sinistral-exaltation", "bone-preserved", "omen-sinistral-necromancy"]) assert.ok(found.includes(id), `${id} adds a prefix`);
  for (const id of ["chaos", "annul", "divine", "essence-perfect", "alloy", "omen-putrefaction", "omen-dextral-exaltation", "omen-dextral-necromancy", "liquid-ancient-ferocity"]) {
    assert.ok(!found.includes(id), `${id} does not add a prefix`);
  }
  assert.ok(prefix.options.every((o) => o.group === "add" && o.atRisk.length === 0), "filling risks no mod");
  assert.ok(found.indexOf("omen-sinistral-exaltation") < found.indexOf("exalt"), "a move that guarantees the side comes first");
  assert.equal(prefix.options.find((o) => o.move.id === "omen-sinistral-exaltation")!.note, "lands on this side");
  assert.match(prefix.options.find((o) => o.move.id === "exalt")!.note ?? "", /may land on a suffix/);

  const forced = respond(ringLines(cat, ["IncreasedLife"], SUFFIXES));
  const only = run(forced, { kind: "fill", side: "prefix" });
  assert.equal(only.options.find((o) => o.move.id === "exalt")!.note, "only this side has room");
  assert.match(only.options.find((o) => o.move.id === "bone-preserved")!.note ?? "", /not controlled/, "bones are never assumed to be forced");
  const lopsided = respond(ringLines(cat, ["IncreasedLife"], SUFFIXES.slice(0, 2)));
  const two = run(lopsided, { kind: "fill", side: "prefix" }).options.find((o) => o.move.id === "omen-greater-exaltation")!;
  assert.equal(two.note, "at least one must land on this side", "two mods into one free suffix");
}

function testChange(cat: CraftCatalog, respond: Respond): void {
  const full = respond(ringLines(cat, PREFIXES, SUFFIXES));
  const life = keyOf(full, /maximum Life/i);
  const res = run(full, { kind: "change", key: life });
  const by = new Map(res.options.map((o) => [o.move.id, o]));
  assert.equal(by.get("annul")!.group, "frees");
  assert.equal(by.get("annul")!.atRisk.length, 5, "every other mod is at risk from a random removal");
  assert.equal(by.get("omen-sinistral-annulment")!.atRisk.length, 2, "only the other prefixes");
  assert.equal(by.get("chaos")!.group, "replace");
  assert.equal(by.get("divine")!.group, "reroll");
  assert.equal(by.get("bone-preserved")!.group, "replace", "a full item's bone removes a mod first");
  for (const id of ["exalt", "omen-dextral-annulment", "omen-dextral-erasure", "omen-light", "catalyst"]) assert.ok(!by.has(id), `${id} cannot change this prefix`);
  const groups = res.options.map((o) => o.group);
  assert.deepEqual(groups, [...groups].sort((a, b) => ["frees", "replace", "reroll", "rebuild"].indexOf(a) - ["frees", "replace", "reroll", "rebuild"].indexOf(b)));

  const kept = new Set([keyOf(full, /Fire Resistance/)]);
  const guarded = run(full, { kind: "change", key: life }, kept);
  assert.equal(guarded.options[0]!.move.id, "omen-sinistral-annulment", "what spares the kept suffix goes first");
  assert.equal(guarded.options.find((o) => o.move.id === "annul")!.keptAtRisk, 1);
  assert.throws(() => run(full, { kind: "change", key: "a99" }), /no modifier line/);
}

function testWhittlingAndDesecrated(cat: CraftCatalog, respond: Respond): void {
  const full = respond(ringLines(cat, PREFIXES, SUFFIXES));
  const lines = modLines(full.state);
  const min = Math.min(...lines.map((l) => l.level!));
  for (const line of lines) {
    const has = ids(run(full, { kind: "change", key: line.key })).includes("omen-whittling");
    assert.equal(has, line.level === min, `Whittling takes only the lowest level (${line.text}, ${line.level} vs ${min})`);
  }
  const des = respond(ringLines(cat, ["IncreasedLife"], ["FireResistance"], [ringDesecratedSuffix(cat)]));
  const desKey = modLines(des.state).find((l) => l.kind === "desecrated")!.key;
  assert.equal(run(des, { kind: "change", key: desKey }).options.find((o) => o.move.id === "omen-light")?.atRisk.length, 0);
  assert.ok(!ids(run(des, { kind: "change", key: keyOf(des, /maximum Life/i) })).includes("omen-light"));
}

function testNotClickable(cat: CraftCatalog, respond: Respond): void {
  const fractured = renderFamily(cat, RING.itemClass, RING.base, "prefix", "IncreasedLife", "fractured");
  const r = respond([...fractured, ...ringLines(cat, [], ["FireResistance"]), "Grants 3 Moonbeams per Sneeze"]);
  const lines = modLines(r.state);
  const reason = (match: (l: (typeof lines)[number]) => boolean) => lineBlockReason(lines.find(match)!, r.locked);
  assert.match(reason((l) => l.kind === "fractured") ?? "", /fractured/);
  assert.match(reason((l) => l.unmatched) ?? "", /not recognised/);
  assert.equal(reason((l) => /Fire/.test(l.text)), null);
  const fire = run(r, { kind: "change", key: keyOf(r, /Fire Resistance/) });
  const annul = fire.options.find((o) => o.move.id === "annul")!;
  assert.deepEqual(annul.atRisk.map((l) => l.unmatched), [true], "the fractured mod is safe, the unread line is not");

  const corrupted = respond(ringLines(cat, ["IncreasedLife"], ["FireResistance"]), "Rare", ["Corrupted"]);
  assert.ok(corrupted.locked);
  for (const line of modLines(corrupted.state)) assert.equal(lineBlockReason(line, corrupted.locked), corrupted.locked);
  assert.equal(intentHint(corrupted), `Nothing to change: ${corrupted.locked}.`);
}

function testReasons(cat: CraftCatalog, respond: Respond): void {
  const r = respond(ringLines(cat, ["IncreasedLife"], ["FireResistance"]));
  const blocked = [
    { id: "exalt", label: "Exalted Orb", family: "currency" as const, reason: "no open affix slot", source: "kb", verified: true },
    { id: "chaos", label: "Chaos Orb", family: "currency" as const, reason: "needs a rare item", source: "kb", verified: true },
  ];
  const fill = intentMoves({ state: r.state, moves: [], blocked, intent: { kind: "fill", side: "prefix" }, kept: none });
  assert.deepEqual([fill.options, fill.blocked.map((b) => b.id)], [[], ["exalt"]], "only refusals that are about this intent");
  const change = intentMoves({ state: r.state, moves: [], blocked, intent: { kind: "change", key: "a0" }, kept: none });
  assert.deepEqual(change.blocked.map((b) => b.id), ["chaos"]);
}

const budget: CraftBudget = {
  ...resolveBudget({ unit: "div", amount: 1 }, null, 40), chaosPerDivine: 40, onlyAffordable: false,
  setAmount: () => undefined, setUnit: () => undefined, setOnlyAffordable: () => undefined, resetToNetWorth: null,
};

function testMarkup(cat: CraftCatalog, respond: Respond): void {
  const choice = { intent: null, kept: none, onIntent: () => undefined, onKeep: () => undefined };
  const card = (r: CraftMovesResponse) => markup(createElement(ItemIntentCard, { r, choice }));
  const open = card(respond(ringLines(cat, ["IncreasedLife"], ["FireResistance"])));
  assert.equal(open.match(/<button[^>]*aria-expanded="false"/g)?.length, 6, "two mods and four open slots are buttons");
  assert.match(textOf(open), /Doom Loop .*open prefix/);
  const locked = card(respond(ringLines(cat, ["IncreasedLife"], ["FireResistance"]), "Rare", ["Corrupted"]));
  assert.ok(!locked.includes("aria-expanded") && locked.includes('aria-disabled="true"') && locked.includes('role="tooltip"'));
  const odd = card(respond([...ringLines(cat, ["IncreasedLife"], []), "Grants 3 Moonbeams per Sneeze"]));
  assert.match(textOf(odd), /Moonbeams .*not recognised/);

  const full = respond(ringLines(cat, PREFIXES, SUFFIXES));
  const change: Intent = { kind: "change", key: keyOf(full, /maximum Life/i) };
  const moves = markup(createElement(IntentMoves, { r: full, intent: change, kept: new Set([keyOf(full, /Fire Resistance/)]), budget }));
  const text = textOf(moves);
  for (const s of ["Frees this slot", "Can change this mod", "Rerolls, keeps the mod", "also at risk", "(you keep this)", "not priced", "no odds"]) {
    assert.ok(text.includes(s), `missing "${s}"`);
  }
  const idle = markup(createElement(IntentMoves, { r: full, intent: null, kept: none, budget }));
  assert.match(idle, /role="status"[^>]*>Tap a mod/, "the live region exists before the first tap");

  const slot = markup(createElement(IntentMoves, { r: respond(ringLines(cat, ["IncreasedLife"], ["FireResistance"])), intent: { kind: "fill", side: "suffix" }, kept: none, budget }));
  assert.match(textOf(slot), /Fill the open suffix .*Can add to this side \(suffix\)/);
}

export function runIntentCases(cat: CraftCatalog, build: (text: string) => CraftMovesResponse): void {
  const respond: Respond = (lines, rarity = "Rare", extra) => build(itemText({ ...RING, rarity, ilvl: 82, lines, extra }));
  testEffectCoverage();
  testFill(cat, respond);
  testChange(cat, respond);
  testWhittlingAndDesecrated(cat, respond);
  testNotClickable(cat, respond);
  testReasons(cat, respond);
  testMarkup(cat, respond);
}
