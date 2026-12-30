import assert from "node:assert/strict";
import { createActionCtx, DEFAULT_SCOPE, legalActions, WIDE_SCOPE } from "../../../core/craft/engine/actions";
import type { ActionCtx, SearchScope } from "../../../core/craft/engine/actions";
import { lowestLevelPick } from "../../../core/craft/engine/actions/whittle";
import { compileTarget, type CompiledTarget } from "../../../core/craft/engine/compile";
import { PESSIMISTIC_RULES, RULE_VARIANTS, type RuleOptions } from "../../../core/craft/engine/ruleOptions";
import { allSlots, isMark, limitOf, lockedCount, makeState, removable, SIDES, slotInfo, stateId, stateKey } from "../../../core/craft/engine/state";
import type { EngineAction, EngineState } from "../../../core/craft/engine/types";
import { seededRandom } from "../../../core/craft/engine/walks";
import { physicalBow } from "../../../core/craft/targets/physicalBow";
import type { AffixSide, CraftCatalog } from "../../../core/tools/craftmoves/catalog";
import type { Affix } from "../../../core/tools/craftmoves/classify";
import { evaluateRules } from "../../../core/tools/craftmoves/rules";
import { MARK_RULES, replacingWriteCheck, type MarkableState } from "../../../core/tools/craftmoves/ruleTableMarks";
import { near, syntheticWeights } from "./fixtures";

/**
 * Random walks over real bow modifiers with everything allowed: every offered currency use must be
 * legal by the shared rule table, which the engine's generators do not read, and every outcome list
 * must be complete and lead to items that can exist.
 */

const WALKS = 150;
const STEPS = 40;

const RARITY = { N: "Normal", M: "Magic", R: "Rare" } as const;

function affixOf(token: string, side: AffixSide): Affix {
  const i = slotInfo(token);
  const kind = i.kind === "unrevealed" ? "desecrated" : i.kind === "mark" ? "explicit" : i.crafted ? "crafted" : i.desecrated ? "desecrated" : i.locked ? "fractured" : "explicit";
  return { lines: [token], kind, fractured: i.kind === "mod" && i.locked, side, family: null, modId: null, level: 1, tier: null, unrevealed: i.kind === "unrevealed", note: null };
}

/** The engine's item as the rule table sees one. */
function asItemState(s: EngineState, ilvl: number): MarkableState {
  const affixes = SIDES.flatMap((side) => s[side].tokens.map((t) => affixOf(t, side)));
  const [p, x] = [limitOf(s, "prefix"), limitOf(s, "suffix")];
  const [prefixes, suffixes] = [s.prefix.tokens.length, s.suffix.tokens.length];
  const count = (test: (a: Affix) => boolean): number => affixes.filter(test).length;
  return {
    rarity: RARITY[s.rarity], itemClass: "Bows", baseType: "Warmonger Bow", ilvl, quality: 20, maxQuality: null,
    corrupted: false, mirrored: false, unidentified: false, jewel: false, timeLost: false,
    affixes, prefixes, suffixes, capacity: { p, s: x, total: p + x },
    openPrefixes: p - prefixes, openSuffixes: x - suffixes, openTotal: p + x - prefixes - suffixes,
    slots: { crafted: count((a) => a.kind === "crafted"), desecrated: count((a) => a.kind === "desecrated"), fractured: count((a) => a.fractured), unrevealed: count((a) => a.unrevealed) },
    craftedCap: s.craftedCap, unmatched: [], flags: [], marks: allSlots(s).filter(isMark).length, freeSockets: s.sockets,
  };
}

const GRADE = { base: "", greater: "-greater", perfect: "-perfect" } as const;
const LICH_RULE = { amanamu: "omen-liege", kurgal: "omen-blackblooded", ulaman: "omen-sovereign" } as const;
const BONE = { g: "bone-gnawed", p: "bone-preserved", a: "bone-ancient" } as const;
const SIDE_OF = { dextral: "suffix", sinistral: "prefix" } as const;

const keyOf = <T extends object>(table: T, key: string | undefined): T[keyof T] | null => (key != null && key in table ? table[key as keyof T] : null);

/** Every rule of the shared table that must allow this use: the orb and each omen on it. */
function ruleIds(a: EngineAction): string[] {
  const [head = "", ...omens] = a.id.split("+");
  const [verb = "", grade] = head.split(".");
  const dir = omens.find((o) => o === "dextral" || o === "sinistral");
  const suffix = keyOf(GRADE, grade) ?? "";
  switch (a.kind) {
    case "transmute": case "regal": return [`${verb}${suffix}`];
    case "augment": return [`aug${suffix}`];
    case "exalt": return [`exalt${suffix}`, ...(omens.includes("two") ? [dir ? `omen-${dir}-greater-exaltation` : "omen-greater-exaltation"] : dir ? [`omen-${dir}-exaltation`] : [])];
    case "annul": return ["annul", ...(grade === "light" ? ["omen-light"] : grade === "plain" ? [] : [`omen-${grade}-annulment`])];
    case "chaos": return [`chaos${suffix}`, ...(omens.includes("whittling") ? ["omen-whittling"] : []), ...(dir ? [`omen-${dir}-erasure`] : [])];
    case "fracture": return ["fracture"];
    case "essence": return ["essence-greater"];
    case "perfect-essence": return ["essence-perfect", ...(dir ? [`omen-${dir}-crystallisation`] : [])];
    case "alloy": return ["alloy", ...(dir ? [`omen-${dir}-crystallisation`] : [])];
    case "bone": return [keyOf(BONE, grade)!, ...omens.flatMap((o) => (o === dir ? [`omen-${dir}-necromancy`] : [keyOf(LICH_RULE, o)!]))];
    case "reveal": return ["omen-abyssal-echoes"];
    case "mark": case "reforge": case "socket": return [];
  }
}

function checkMarkRules(ctx: ActionCtx, a: EngineAction, item: MarkableState): void {
  const [verb, what, side] = a.id.split(".");
  const id = verb === "reforge" ? "reforge" : verb === "socket" ? `socket-${what}` : `mark-${{ 0: "crimson", 35: "sanguine", 50: "sovereign" }[Number(what)]}`;
  const rule = MARK_RULES.find((r) => r.id === id);
  assert.ok(rule, `${a.id} has a rule`);
  const v = rule.check(item, verb === "mark" ? (side as AffixSide) : undefined);
  assert.ok(v && "pass" in v, `${a.id} is legal: ${JSON.stringify(v)}`);
  assert.ok(ctx.target.spec.ilvl > 0);
}

function checkLegal(ctx: ActionCtx, s: EngineState, actions: readonly EngineAction[]): void {
  const item = asItemState(s, ctx.target.spec.ilvl);
  const allowed = new Set(evaluateRules(item).moves.map((m) => m.id));
  for (const a of actions) {
    const ids = ruleIds(a);
    for (const id of ids) assert.ok(allowed.has(id), `${a.id} needs ${id}, refused on ${stateKey(s)}`);
    if (ids.length === 0) checkMarkRules(ctx, a, item);
    if (a.kind !== "perfect-essence" && a.kind !== "alloy") continue;
    const w = ctx.writes.find((x) => a.id.split("+")[0] === `write.${x.itemId}`)!;
    const v = replacingWriteCheck(item, w.side);
    assert.ok(v && "pass" in v, `${a.id} can remove something on ${stateKey(s)}`);
  }
}

const KEYS = /^pp\d$/;

/** What no item can be, whatever led to it. */
function checkItem(s: EngineState, before: EngineState): void {
  const where = `${stateKey(before)} -> ${stateKey(s)}`;
  const infos = allSlots(s).map(slotInfo);
  const mods = infos.flatMap((i) => (i.kind === "mod" ? [i] : []));
  for (const side of SIDES) assert.ok(s[side].tokens.length <= limitOf(s, side), `too many mods: ${where}`);
  assert.ok(mods.filter((m) => m.crafted).length <= s.craftedCap, `crafted limit: ${where}`);
  assert.ok(infos.filter((i) => i.kind === "unrevealed" || (i.kind === "mod" && i.desecrated)).length <= 1, `one desecrated mod: ${where}`);
  for (const family of [KEYS, /^fp$/, /^hy$/, /^a[sa]$/]) assert.ok(mods.filter((m) => family.test(m.classId)).length <= 1, `one mod per group: ${where}`);
  const locks = (x: EngineState): number => lockedCount(x);
  assert.ok(locks(s) >= locks(before), `a fractured mod was lost: ${where}`);
}

function checkOutcomes(s: EngineState, a: EngineAction): EngineState[] {
  const r = a.result;
  if (r.kind === "rolled") {
    near(r.outcomes.reduce((n, o) => n + o.p, 0), 1, `${a.id} on ${stateKey(s)} adds up`, 1e-9);
    for (const o of r.outcomes) assert.ok(o.p > 0, `${a.id}: an outcome with no chance`);
    assert.equal(new Set(r.outcomes.map((o) => stateId(o.state))).size, r.outcomes.length, `${a.id}: equal items are merged`);
    return r.outcomes.map((o) => o.state);
  }
  near(r.sets.reduce((n, x) => n + x.p, 0), 1, `${a.id} on ${stateKey(s)} adds up`, 1e-9);
  for (const x of r.sets) assert.ok(x.p > 0 && x.mask > 0 && x.mask < 2 ** r.options.length, `${a.id}: a set of offered options`);
  return [...r.options];
}

interface Seen {
  states: Set<number>;
  uses: number;
  kinds: Set<string>;
}

function walk(ctx: ActionCtx, random: () => number, seen: Seen): void {
  let s = makeState({ rarity: "N" });
  let reforges = 0;
  for (let step = 0; step < STEPS; step++) {
    const actions = legalActions(ctx, s);
    if (actions.length === 0) return;
    // the kind first: rare kinds must not drown among the many essences and exalts
    const kinds = [...new Set(actions.map((a) => a.kind))];
    const kind = kinds[Math.floor(random() * kinds.length)]!;
    const list = actions.filter((a) => a.kind === kind);
    const a = list[Math.floor(random() * list.length)]!;
    if (!seen.states.has(stateId(s))) checkLegal(ctx, s, actions);
    seen.states.add(stateId(s));
    const next = checkOutcomes(s, a);
    for (const x of next) checkItem(x, s);
    seen.uses++;
    seen.kinds.add(a.kind);
    if (a.kind === "reforge") reforges++;
    assert.ok(reforges <= 1, "an item is reforged once");
    s = next[Math.floor(random() * next.length)]!;
    if (s.reforged) assert.ok(legalActions(ctx, s).every((x) => x.kind !== "mark" && x.kind !== "reforge" && x.kind !== "fracture"), "nothing marks, reforges or fractures it again");
  }
}

/** Exact rules on single items, so a refusal is tested and not only what is offered. */
function refusals(ctx: ActionCtx): void {
  const kinds = (s: EngineState): Set<string> => new Set(legalActions(ctx, s).map((a) => a.kind));
  const full = makeState({ rarity: "R", prefix: ["pp1", "fp:c", "hy"], suffix: ["ns1", "ns1", "ns1"] });
  assert.ok(!kinds(full).has("exalt") && !kinds(full).has("perfect-essence"), "full, and the crafted slot is taken");
  assert.ok(kinds(full).has("socket"), "Astrid's Creativity makes room for a second crafted mod");
  const desecrated = makeState({ rarity: "R", prefix: ["pp1"], suffix: ["aa:d"] });
  assert.ok(!kinds(desecrated).has("bone") && kinds(desecrated).has("mark"), "one desecrated mod, and it can be marked");
  const locked = makeState({ rarity: "R", prefix: ["pp1:l", "fp"], suffix: ["ns1", "ns1", "as"] });
  assert.ok(!kinds(locked).has("mark") && !kinds(locked).has("fracture") && !kinds(locked).has("reforge"), "a fractured mod shuts out marks and the orb");
  assert.ok(removable(locked).every((r) => r.token !== "pp1:l"), "a fractured mod is never removed");
}

/** The plan's own search leaves some things out, but never says in what order the rest is done. */
function planLimits(target: CompiledTarget): void {
  const ids = (scope: SearchScope, s: EngineState): string[] => legalActions(createActionCtx(target, PESSIMISTIC_RULES, scope), s).map((a) => a.id);
  const offers = (what: string, s: EngineState, ...starts: string[]): void => {
    const made = ids(DEFAULT_SCOPE, s);
    for (const start of starts) assert.ok(made.some((id) => id.startsWith(start)), `${what}: ${start} is offered (${made.join(", ")})`);
  };
  // each of these used to have to wait for another step, and made plans up to 18% dearer
  offers("the other side still open", makeState({ rarity: "R", prefix: ["pp1", "fp:c"], suffix: ["ns1"] }), "socket.astrid");
  offers("an unrevealed mod", makeState({ rarity: "R", prefix: ["pp1", "fp:c", "np1"], suffix: ["ns1", "?p-"], craftedCap: 2 }), "reveal", "write.", "mark.", "exalt.", "chaos.", "annul.", "fracture");
  offers("a mark", makeState({ rarity: "R", prefix: ["pp1", "fp:c", "@35"], suffix: ["ns1"] }), "reforge", "exalt.", "bone.", "chaos.", "socket.astrid");
  offers("an empty crafted slot", makeState({ rarity: "R", prefix: ["pp1", "fp:c"], suffix: ["ns1"], craftedCap: 2 }), "write.", "exalt.", "bone.", "mark.");
  const whittles = (scope: SearchScope, prefix: string[]): boolean => ids(scope, makeState({ rarity: "R", prefix, suffix: ["as", "ns1"] })).some((id) => id.includes("whittling"));
  assert.ok(whittles(DEFAULT_SCOPE, ["pp1", "fp"]), "unwanted mods on one side");
  const alone = (scope: SearchScope): boolean => ids(scope, makeState({ rarity: "R", prefix: ["pp1", "np1"], suffix: ["as", "ns1"] })).some((id) => id.endsWith("whittling"));
  assert.ok(!alone(DEFAULT_SCOPE) && alone(WIDE_SCOPE), "Whittling on its own waits until they are all on one side");
  // round 6
  offers("unwanted mods on both sides", makeState({ rarity: "R", prefix: ["pp1", "np1"], suffix: ["as", "ns1"] }), "chaos.greater+sinistral", "chaos.greater+dextral", "chaos.greater+whittling+sinistral", "chaos.greater+whittling+dextral");
  offers("two suffixes and a free socket", makeState({ rarity: "R", prefix: ["pp1"], suffix: ["as", "ns1"] }), "socket.serle");
}

/** Review finding 5: Whittling looks at modifier levels, and a lich mod is always level 65. */
function lichLevels(target: CompiledTarget): void {
  const lich = target.families.filter((f) => f.lich != null).flatMap((f) => f.tiers);
  assert.ok(lich.length > 0 && lich.every((x) => x.level === 65), "lich mods are level 65");
  assert.ok(lich.every((x) => x.classId === "aa" || /^(l|xl)/.test(x.classId)), "and in classes of their own, so taking one at a reveal is a choice of its own");
  const taken = (prefix: string[], suffix: string[], token: string): number => {
    const s = makeState({ rarity: "R", prefix, suffix });
    const without = makeState({ rarity: "R", prefix, suffix: suffix.filter((x) => x !== token) });
    return lowestLevelPick(target, s).filter((o) => stateId(o.state) === stateId(without)).reduce((n, o) => n + o.p, 0);
  };
  near(taken(["pp1"], ["ls:d"], "ls:d"), 1, "level 65 goes before a level 82 mod");
  near(taken(["pp1"], ["aa:d"], "aa:d"), 1, "the wanted lich mod too");
  near(taken(["pp1"], ["as", "ls:d"], "ls:d"), 0, "but after attack speed, whose tiers end at level 37");
  const mixed = taken(["pp1"], ["pl", "ls:d"], "ls:d");
  assert.ok(mixed > 0 && mixed < 1, `against +3 (level 55) or better projectile levels it depends on the tier: ${mixed}`);
}

/** Round 4: junk from a Perfect orb shields a wanted mod less, and an item does not tell where its junk came from. */
function whittlingIsCareful(target: CompiledTarget): void {
  const s = makeState({ rarity: "R", prefix: ["np1", "pp2"], suffix: [] });
  const wanted = target.families.flatMap((f) => f.tiers).find((x) => x.classId === "pp2")!.level;
  const junk = target.families.flatMap((f) => (f.tiers.some((x) => x.level >= 50) ? f.tiers.filter((x) => x.level >= 50) : f.tiers.slice(-1))).filter((x) => x.classId === "np1");
  const lost = junk.reduce((n, x) => n + x.weight * (x.level > wanted ? 1 : x.level === wanted ? 0.5 : 0), 0) / junk.reduce((n, x) => n + x.weight, 0);
  const without = stateId(makeState({ rarity: "R", prefix: ["np1"], suffix: [] }));
  near(lowestLevelPick(target, s).filter((o) => stateId(o.state) === without).reduce((n, o) => n + o.p, 0), lost, "how often the wanted mod goes when the junk came from a Perfect orb");
}

/** Round 6: an Erasure omen beside Whittling or alone limits what goes, never where the new mod lands. */
function erasure(target: CompiledTarget): void {
  const s = makeState({ rarity: "R", prefix: ["pp2", "np1"], suffix: ["pl", "ns1"] });
  const left = (pick: ReturnType<typeof lowestLevelPick>): Array<[string, number]> => pick.map((o) => [`${o.state.prefix.tokens.join("+")}|${o.state.suffix.tokens.join("+")}`, o.p]);
  const [all, prefixes, suffixes] = [undefined, "prefix" as const, "suffix" as const].map((side) => left(lowestLevelPick(target, s, side)));
  assert.ok(all!.some(([k]) => k.startsWith("np1+pp2|")) && all!.some(([k]) => k.endsWith("|ns1+pl")), "without it either side may lose a mod");
  assert.ok(prefixes!.every(([k]) => k.endsWith("|ns1+pl")) && suffixes!.every(([k]) => k.startsWith("np1+pp2|")), "with it only the side it names, also when asked one after the other");
  for (const list of [prefixes!, suffixes!]) near(list.reduce((n, [, p]) => n + p, 0), 1, "and one of them always goes");
  const { result } = legalActions(createActionCtx(target, PESSIMISTIC_RULES), s).find((a) => a.id === "chaos.greater+dextral")!;
  assert.ok(result.kind === "rolled" && result.outcomes.every((o) => o.state.prefix.tokens.includes("pp2") && o.state.prefix.tokens.includes("np1")), "Dextral Erasure alone never takes a prefix");
  assert.ok(result.kind === "rolled" && result.outcomes.some((o) => o.state.prefix.tokens.length === 3), "but the new mod may be one");
}

export function runLegalityCases(cat: CraftCatalog): string {
  const spec = physicalBow({ critDamage: true });
  const target = compileTarget({ cat, spec, weights: syntheticWeights(cat, spec.itemClass, spec.base) });
  planLimits(target);
  erasure(target);
  lichLevels(target);
  whittlingIsCareful(target);
  const seen: Seen = { states: new Set(), uses: 0, kinds: new Set() };
  const random = seededRandom(11);
  const readings: readonly RuleOptions[] = [PESSIMISTIC_RULES, ...RULE_VARIANTS.map((v) => v.rules)];
  for (const rules of readings) {
    const ctx = createActionCtx(target, rules, WIDE_SCOPE);
    refusals(ctx);
    for (let i = 0; i < WALKS; i++) walk(ctx, random, seen);
  }
  assert.ok(seen.states.size > 5_000, `enough items seen: ${seen.states.size}`);
  assert.deepEqual([...seen.kinds].sort(), ["alloy", "annul", "augment", "bone", "chaos", "essence", "exalt", "fracture", "mark", "perfect-essence", "reforge", "regal", "reveal", "socket", "transmute"], "every kind of currency was used");
  return `${seen.states.size} items, ${seen.uses} uses`;
}
