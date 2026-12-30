import type { AffixSide, BoneTier, EngineState, Lich, Side, SlotInfo, SlotToken } from "./types";

/** Slot tokens, canonical keys and the pure edits every action is written with. */

const LICH_CODE: Record<Lich, string> = { amanamu: "a", kurgal: "k", ulaman: "u" };
const LICH_OF: Record<string, Lich | null> = { a: "amanamu", k: "kurgal", u: "ulaman", "-": null };
const CLASS_ID = /^[a-z][a-z0-9]*$/;

const infoCache = new Map<SlotToken, SlotInfo>();

function parseToken(token: SlotToken): SlotInfo {
  if (token.startsWith("@")) return { kind: "mark", floor: Number(token.slice(1)) };
  if (token.startsWith("?")) {
    const bone = token[1] as BoneTier;
    return { kind: "unrevealed", bone, lich: LICH_OF[token[2]!] ?? null };
  }
  const [classId, flags = ""] = token.split(":") as [string, string?];
  if (!CLASS_ID.test(classId)) throw new Error(`craft engine: bad slot token "${token}"`);
  return { kind: "mod", classId, crafted: flags.includes("c"), desecrated: flags.includes("d"), locked: flags.includes("l") };
}

export function slotInfo(token: SlotToken): SlotInfo {
  const hit = infoCache.get(token);
  if (hit) return hit;
  const info = parseToken(token);
  infoCache.set(token, info);
  return info;
}

export interface SlotFlags {
  crafted?: boolean;
  desecrated?: boolean;
  locked?: boolean;
}

export function modToken(classId: string, flags: SlotFlags = {}): SlotToken {
  const f = `${flags.crafted ? "c" : ""}${flags.desecrated ? "d" : ""}${flags.locked ? "l" : ""}`;
  return f ? `${classId}:${f}` : classId;
}

export const markToken = (floor: number): SlotToken => `@${floor}`;
export const unrevealedToken = (bone: BoneTier, lich: Lich | null): SlotToken => `?${bone}${lich ? LICH_CODE[lich] : "-"}`;

export const isLocked = (t: SlotToken): boolean => {
  const i = slotInfo(t);
  return i.kind === "mod" && i.locked;
};
export const isCrafted = (t: SlotToken): boolean => {
  const i = slotInfo(t);
  return i.kind === "mod" && i.crafted;
};
/** Fills the item's one desecrated slot, revealed or not. */
export const isDesecrated = (t: SlotToken): boolean => {
  const i = slotInfo(t);
  return i.kind === "unrevealed" || (i.kind === "mod" && i.desecrated);
};
export const isMark = (t: SlotToken): boolean => t.startsWith("@");
export const isUnrevealed = (t: SlotToken): boolean => t.startsWith("?");

export const SIDES: readonly AffixSide[] = ["prefix", "suffix"];
export const otherSide = (side: AffixSide): AffixSide => (side === "prefix" ? "suffix" : "prefix");

interface SideMeta extends Side {
  added: Map<SlotToken, SideMeta>;
  removed: Map<number, SideMeta>;
  crafted: number;
  desecrated: number;
  locked: number;
  marks: number;
  /** Slots a random removal may take: fractured mods never (item text: "cannot be removed"). */
  removable: readonly number[];
}

const sides = new Map<string, SideMeta>();
const byId: SideMeta[] = [];
/** Two side ids and the flags must fit one safe integer key. */
const MAX_SIDES = 1 << 20;

function internSide(tokens: readonly SlotToken[]): SideMeta {
  const ordered = [...tokens].sort();
  const key = ordered.join(",");
  const hit = sides.get(key);
  if (hit) return hit;
  if (byId.length >= MAX_SIDES) throw new Error("craft engine: too many distinct item sides for one process");
  const count = (pred: (t: SlotToken) => boolean): number => ordered.filter(pred).length;
  const made: SideMeta = {
    id: byId.length,
    tokens: Object.freeze(ordered),
    added: new Map(),
    removed: new Map(),
    crafted: count(isCrafted),
    desecrated: count(isDesecrated),
    locked: count(isLocked),
    marks: count(isMark),
    removable: ordered.flatMap((t, i) => (isLocked(t) ? [] : [i])),
  };
  sides.set(key, made);
  byId.push(made);
  return made;
}

const meta = (side: Side): SideMeta => byId[side.id]!;

export const allSlots = (s: EngineState): readonly SlotToken[] => [...s.prefix.tokens, ...s.suffix.tokens];

/** Affix limit of a side at the item's current rarity (a magic item holds one of each). */
export function limitOf(s: EngineState, side: AffixSide): number {
  if (s.rarity === "N") return 0;
  if (s.rarity === "M") return 1;
  return side === "prefix" ? s.maxPrefix : s.maxSuffix;
}

export const openOn = (s: EngineState, side: AffixSide): number => limitOf(s, side) - s[side].tokens.length;
export const openSides = (s: EngineState): AffixSide[] => SIDES.filter((side) => openOn(s, side) > 0);
export const isFull = (s: EngineState): boolean => openOn(s, "prefix") <= 0 && openOn(s, "suffix") <= 0;

export const craftedCount = (s: EngineState): number => meta(s.prefix).crafted + meta(s.suffix).crafted;
export const desecratedCount = (s: EngineState): number => meta(s.prefix).desecrated + meta(s.suffix).desecrated;
export const lockedCount = (s: EngineState): number => meta(s.prefix).locked + meta(s.suffix).locked;
export const markCount = (s: EngineState): number => meta(s.prefix).marks + meta(s.suffix).marks;

export interface SlotRef {
  side: AffixSide;
  index: number;
  token: SlotToken;
}

const refsOn = (s: EngineState, side: AffixSide): SlotRef[] => meta(s[side]).removable.map((index) => ({ side, index, token: s[side].tokens[index]! }));

/** Every slot a random removal may take. */
export const removable = (s: EngineState, side?: AffixSide): SlotRef[] => (side ? refsOn(s, side) : [...refsOn(s, "prefix"), ...refsOn(s, "suffix")]);

const withSide = (s: EngineState, side: AffixSide, next: Side): EngineState => (side === "prefix" ? { ...s, prefix: next } : { ...s, suffix: next });

export function addSlot(s: EngineState, side: AffixSide, token: SlotToken): EngineState {
  if (openOn(s, side) <= 0) throw new Error(`craft engine: no open ${side} for ${token} in ${stateKey(s)}`);
  const from = meta(s[side]);
  const hit = from.added.get(token);
  if (hit) return withSide(s, side, hit);
  const made = internSide([...from.tokens, token]);
  from.added.set(token, made);
  return withSide(s, side, made);
}

export function removeSlot(s: EngineState, ref: SlotRef): EngineState {
  const from = meta(s[ref.side]);
  const hit = from.removed.get(ref.index);
  if (hit) return withSide(s, ref.side, hit);
  const made = internSide(from.tokens.filter((_, i) => i !== ref.index));
  from.removed.set(ref.index, made);
  return withSide(s, ref.side, made);
}

export const replaceSlot = (s: EngineState, ref: SlotRef, token: SlotToken): EngineState => addSlot(removeSlot(s, ref), ref.side, token);

const RARITIES = ["N", "M", "R"];

/** One integer per distinct pair of sides, whatever the limits and flags. */
export const sidesId = (s: EngineState): number => s.prefix.id * MAX_SIDES + s.suffix.id;

/**
 * One integer per distinct item: what the graph and the outcome lists index by. `reforged` is not part
 * of it: a reforged item always holds a fractured mod, and nothing asks how a mod came to be fractured.
 */
export function stateId(s: EngineState): number {
  const flags = (((RARITIES.indexOf(s.rarity) * 8 + s.maxPrefix) * 8 + s.maxSuffix) * 4 + s.craftedCap) * 4 + s.sockets;
  return sidesId(s) * 8192 + flags;
}

/** The same identity, readable and stable between runs. */
export const stateKey = (s: EngineState): string =>
  `${s.rarity}|${s.prefix.tokens.join(",")}|${s.suffix.tokens.join(",")}|${s.maxPrefix}${s.maxSuffix}${s.craftedCap}${s.sockets}`;

export interface StateInit extends Partial<Omit<EngineState, "rarity" | "prefix" | "suffix">> {
  rarity: EngineState["rarity"];
  prefix?: readonly SlotToken[];
  suffix?: readonly SlotToken[];
}

/** A state with the ordinary limits of rare gear. */
export function makeState({ prefix = [], suffix = [], ...rest }: StateInit): EngineState {
  const s: EngineState = { maxPrefix: 3, maxSuffix: 3, craftedCap: 1, sockets: 2, reforged: false, ...rest, prefix: internSide(prefix), suffix: internSide(suffix) };
  for (const side of SIDES) if (openOn(s, side) < 0) throw new Error(`craft engine: too many ${side}es in ${stateKey(s)}`);
  return s;
}
