import { z } from "zod/v3";
import type { AffixSide, CraftCatalog } from "../../../tools/craftmoves/catalog";
import { isWanted, type CompiledTarget, type Tier } from "../compile";
import { template } from "../modText";
import { isDesecrated, isUnrevealed, makeState, stateId, markToken, modToken, SIDES, unrevealedToken } from "../state";
import type { EngineState } from "../types";
import { boneIn, historyOf, isReveal, type History } from "./history";
import { ItemShape, type CaseDecision, type CaseMod, type CraftCase } from "./schema";

/**
 * A decision's item as an engine state. What the case leaves open is filled in the plainest way and
 * listed, because a comparison is only as good as the state it starts from.
 */

/** A mod the case names, and the slot token it was read as. */
export interface ReplayedMod {
  text: string;
  side: AffixSide;
  token: string;
  wanted: boolean | null;
}

export interface Reading {
  state: EngineState;
  mods: readonly ReplayedMod[];
  assumed: readonly string[];
}

export type Replayed = Reading | { unscorable: string };

const neutral = (side: AffixSide): string => `n${side[0]}1`;

/** Tiers whose text matches, best first. */
function tiersOf(cat: CraftCatalog, t: CompiledTarget, m: CaseMod): Tier[] {
  const lich = m.kind === "desecrated";
  return t.families
    .filter((f) => (f.lich == null || lich) && (m.side == null || f.side === m.side))
    .flatMap((f) => f.tiers)
    .filter((x) => template(cat.mods[x.modId]!.text) === template(m.text))
    .sort((a, b) => b.level - a.level);
}

function classFor(cat: CraftCatalog, t: CompiledTarget, m: CaseMod, side: AffixSide, h: History, assumed: string[]): string {
  if (m.kind === "crafted") {
    const w = t.writes.find((x) => template(cat.mods[x.modId]!.text) === template(m.text));
    if (w) return w.classId;
  }
  const tiers = tiersOf(cat, t, m);
  if (tiers.length === 0) {
    assumed.push(`"${m.text}" is not in the target's pool, read as unwanted`);
    return neutral(side);
  }
  if (m.tier != null) return tiers[Math.min(m.tier, tiers.length) - 1]!.classId;
  if (m.wanted === false) return tiers[tiers.length - 1]!.classId;
  const before = h.tiers.get(template(m.text));
  if (before != null) {
    assumed.push(`tier of "${m.text}" not stated here, read as tier ${before} from earlier in the case`);
    return tiers[Math.min(before, tiers.length) - 1]!.classId;
  }
  const byClass = new Map<string, number>();
  for (const x of tiers) if (isWanted(t.classes.get(x.classId)!)) byClass.set(x.classId, (byClass.get(x.classId) ?? 0) + x.weight);
  const [likeliest] = [...byClass].sort((a, b) => b[1] - a[1]);
  if (!likeliest) return tiers[tiers.length - 1]!.classId;
  assumed.push(`tier of "${m.text}" not stated, read as ${t.classes.get(likeliest[0])!.label}`);
  return likeliest[0];
}

function tokenFor(cat: CraftCatalog, t: CompiledTarget, m: CaseMod, side: AffixSide, h: History, assumed: string[]): string {
  if (/unrevealed/i.test(m.text)) return unrevealedToken(h.bone, h.lich);
  if (m.kind === "marked") return markToken(35);
  return modToken(classFor(cat, t, m, side, h, assumed), { crafted: m.kind === "crafted", desecrated: m.kind === "desecrated", locked: m.kind === "fractured" });
}

/** Slots of a side whose number the case leaves open: all empty, or all taken by mods it does not mention. */
type Unstated = "open" | "taken";
type Tokens = Record<AffixSide, string[]>;

/** Mods the case mentions only by leaving fewer slots open, or that "taken" reads into an unstated side. */
function unnamedCounts(d: CaseDecision, tokens: Tokens, limits: Record<AffixSide, number>, unstated: Unstated, h: History, assumed: string[]): Record<AffixSide, number> {
  const out = { prefix: 0, suffix: 0 };
  let spare = h.bound == null ? Infinity : h.bound - tokens.prefix.length - tokens.suffix.length;
  // a mod nobody named sits first where the magic item showed none
  for (const side of [...SIDES].sort((a, b) => Number(h.magicSides.includes(a)) - Number(h.magicSides.includes(b)))) {
    const open = side === "prefix" ? d.state.openPrefix : d.state.openSuffix;
    const free = limits[side] - tokens[side].length;
    if (open != null) out[side] = Math.max(0, free - open);
    else if (free > 0) {
      out[side] = unstated === "open" ? 0 : Math.max(0, Math.min(free, spare));
      spare -= out[side];
      assumed.push(`open ${side}es not stated, read as ${free - out[side]}`);
    }
  }
  return out;
}

interface Slots {
  tokens: Tokens;
  unnamed: Record<AffixSide, number>;
  limits: Record<AffixSide, number>;
}

/** Where the desecrated mod of the history can sit; null stands for "not on the item". */
function buriedSides(d: CaseDecision, h: History, { tokens }: Slots): ReadonlyArray<AffixSide | null> {
  if (SIDES.some((side) => tokens[side].some(isDesecrated))) return [null];
  const reveals = isReveal(d);
  // a bone needs an item without a desecrated mod, so using one says it is gone
  if (!reveals && (!h.buried || boneIn(d.action.materials) != null)) return [null];
  const side = (reveals ? d.action.side : null) ?? h.buried?.side ?? null;
  return [...(side ? [side] : SIDES), ...(!reveals && h.buried!.maybeGone ? [null] : [])];
}

/** Puts it into a slot nobody named, or into an open one the case says nothing about. */
function bury(d: CaseDecision, h: History, slots: Slots, side: AffixSide, assumed: string[]): Tokens | null {
  const reveals = isReveal(d);
  const hidden = reveals || !h.buried!.revealed;
  const token = hidden ? unrevealedToken(h.buried?.bone ?? h.bone, h.buried?.lich ?? h.lich) : modToken(neutral(side), { desecrated: true });
  const list = [...slots.tokens[side]];
  const at = slots.unnamed[side] > 0 ? list.lastIndexOf(neutral(side)) : -1;
  const open = side === "prefix" ? d.state.openPrefix : d.state.openSuffix;
  if (at >= 0) list[at] = token;
  else if (list.length < slots.limits[side] && (open == null || reveals)) list.push(token);
  else return null;
  assumed.push(`a ${hidden ? "still unrevealed" : "desecrated"} ${side} from the case's history`);
  return { ...slots.tokens, [side]: list };
}

const RARITY: Readonly<Record<string, EngineState["rarity"]>> = { white: "N", normal: "N", magic: "M", rare: "R" };

/** An item a player owns, written down like the items of a case. */
export const OwnedItemSchema = z.object({ rarity: z.enum(["white", "magic", "rare"]), ...ItemShape });
export type OwnedItem = z.infer<typeof OwnedItemSchema>;

/** Slots nobody mentions are read as open. */
export function replayItem(cat: CraftCatalog, t: CompiledTarget, item: OwnedItem): Replayed {
  const d: CaseDecision = { n: 1, t: null, state: { ...item, otherState: null }, action: { do: "", materials: [], omens: [], side: null }, outcomeWanted: null, onMiss: null, attemptsShown: null, statedCostDiv: null, reason: null, confidence: null };
  const c: CraftCase = { videoId: "owned", itemClass: t.spec.itemClass, base: t.spec.base, ilvl: t.spec.ilvl, purpose: null, decisions: [d], generalRules: [] };
  return replayStates1(cat, t, c, d, "open")[0]!;
}

/** Every way to read the item: more than one where the case leaves slots or the desecrated mod's place open. */
export function replayStates(cat: CraftCatalog, t: CompiledTarget, c: CraftCase, d: CaseDecision): Reading[] | { unscorable: string } {
  const all = [...replayStates1(cat, t, c, d, "open"), ...replayStates1(cat, t, c, d, "taken")];
  const read = all.filter((x): x is Reading => !("unscorable" in x));
  const refused = all.find((x): x is { unscorable: string } => "unscorable" in x);
  if (read.length === 0) return refused!;
  return [...new Map(read.map((r) => [stateId(r.state), r] as const)).values()];
}

interface Named {
  tokens: Tokens;
  mods: ReplayedMod[];
}

function namedMods(cat: CraftCatalog, t: CompiledTarget, d: CaseDecision, h: History, assumed: string[]): Named | { unscorable: string } {
  const out: Named = { tokens: { prefix: [], suffix: [] }, mods: [] };
  for (const m of d.state.mods) {
    if (m.side == null) return { unscorable: `side of "${m.text}" not stated` };
    const token = tokenFor(cat, t, m, m.side, h, assumed);
    out.tokens[m.side].push(token);
    out.mods.push({ text: m.text, side: m.side, token, wanted: m.wanted });
  }
  return out;
}

function replayStates1(cat: CraftCatalog, t: CompiledTarget, c: CraftCase, d: CaseDecision, unstated: Unstated): Replayed[] {
  const rarity = RARITY[d.state.rarity?.toLowerCase() ?? ""];
  if (!rarity) return [{ unscorable: "rarity not stated" }];
  if (rarity !== "N" && d.state.mods.length === 0) return [{ unscorable: "the item's mods are not described" }];
  const assumed: string[] = [];
  const h = historyOf(c, d.n);
  const named = namedMods(cat, t, d, h, assumed);
  if ("unscorable" in named) return [named];
  const suffixes = h.serle || named.tokens.suffix.length === 4 ? 4 : 3;
  const limits = rarity === "R" ? { prefix: 3, suffix: suffixes } : rarity === "M" ? { prefix: 1, suffix: 1 } : { prefix: 0, suffix: 0 };
  if (SIDES.some((side) => named.tokens[side].length > limits[side])) return [{ unscorable: "more mods than the item can hold" }];
  const unnamed = rarity === "N" ? { prefix: 0, suffix: 0 } : unnamedCounts(d, named.tokens, limits, unstated, h, assumed);
  const tokens: Tokens = { prefix: [...named.tokens.prefix], suffix: [...named.tokens.suffix] };
  for (const side of SIDES) {
    for (let i = 0; i < unnamed[side]; i++) tokens[side].push(neutral(side));
    if (unnamed[side] > 0) assumed.push(`${unnamed[side]} unnamed ${side}${unnamed[side] > 1 ? "es" : ""}, read as unwanted`);
  }
  const slots: Slots = { tokens, unnamed, limits };
  const built = buriedSides(d, h, slots).map((side): Replayed | null => {
    const own = [...assumed];
    const made = side ? bury(d, h, slots, side, own) : tokens;
    return made && finish(t, rarity, made, named.tokens, h, limits.suffix, { mods: named.mods, assumed: own });
  });
  const real = built.filter((x): x is Replayed => x != null);
  return real.length > 0 ? real : [finish(t, rarity, tokens, named.tokens, h, limits.suffix, { mods: named.mods, assumed })];
}

/** Prefixes hold a weapon's damage: a wanted suffix does not say what prefixes nobody named are. */
function damageUnsaid(t: CompiledTarget, tokens: Tokens, named: Tokens): boolean {
  const hasKey = (side: AffixSide): boolean => tokens[side].some((x) => !isUnrevealed(x) && t.classes.get(x.split(":")[0]!)?.role === "key");
  const unsaid = (side: AffixSide): boolean => tokens[side].filter((x) => x === neutral(side)).length > named[side].filter((x) => x === neutral(side)).length;
  return unsaid("prefix") ? !hasKey("prefix") : unsaid("suffix") && !SIDES.some(hasKey);
}

function finish(t: CompiledTarget, rarity: EngineState["rarity"], tokens: Tokens, named: Tokens, h: History, suffixes: number, rest: Omit<Reading, "state">): Replayed {
  if (rarity === "R" && damageUnsaid(t, tokens, named)) return { unscorable: "a rare whose damage mods are not all named" };
  return { state: makeState({ rarity, ...tokens, maxSuffix: suffixes === 4 ? 4 : 3, ...(h.astrid ? { craftedCap: 2, sockets: 1 } : {}) }), ...rest };
}
