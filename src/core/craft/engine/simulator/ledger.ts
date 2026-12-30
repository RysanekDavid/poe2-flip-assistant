import { ANCIENT_FLOOR, FRACTURE_MIN_MODS, GNAWED_MAX_ILVL, LICH_MIN_ILVL, MARK_ITEMS } from "../ruleOptions";
import { isFixed, room, type Item, type PoolData, type RealWrite, type Slot } from "./item";

/**
 * What a move costs and whether the game allows it, worked out from the move's id and the real item.
 * Nothing is taken from the engine's own edges, so a wrong price or an illegal step there shows up.
 */

const GRADED: Record<string, Record<string, string>> = {
  transmute: { base: "transmute", greater: "greater-orb-of-transmutation", perfect: "perfect-orb-of-transmutation" },
  augment: { base: "aug", greater: "greater-orb-of-augmentation", perfect: "perfect-orb-of-augmentation" },
  regal: { base: "regal", greater: "greater-regal-orb", perfect: "perfect-regal-orb" },
  exalt: { base: "exalted", greater: "greater-exalted-orb", perfect: "perfect-exalted-orb" },
  chaos: { base: "chaos", greater: "greater-chaos-orb", perfect: "perfect-chaos-orb" },
  bone: { g: "gnawed-jawbone", p: "preserved-jawbone", a: "ancient-jawbone" },
};
const SIDE_OMEN: Record<string, string> = { exalt: "exaltation", chaos: "erasure", annul: "annulment", write: "crystallisation", bone: "necromancy" };
const OMEN: Record<string, string> = { two: "omen-of-greater-exaltation", whittling: "omen-of-whittling", light: "omen-of-light", amanamu: "omen-of-the-liege", kurgal: "omen-of-the-blackblooded", ulaman: "omen-of-the-sovereign" };
const RUNE: Record<string, string> = { astrid: "astrids-creativity", serle: "serles-triumph" };

export const REROLL_OMEN = "omen-of-abyssal-echoes";

/** Exchange ids of everything one move uses up. */
export function materialsOf(id: string): string[] {
  const [kind = "", ...rest] = id.split(".");
  const [first = "", ...extras] = rest.join(".").split("+");
  const omen = (key: string): string => {
    const made = key === "sinistral" || key === "dextral" ? SIDE_OMEN[kind] && `omen-of-${key}-${SIDE_OMEN[kind]}` : OMEN[key];
    if (!made) throw new Error(`simulator: ${id} names no omen "${key}"`);
    return made;
  };
  if (kind === "reveal") return first === "echoes" ? [REROLL_OMEN] : [];
  if (kind === "reforge") return [];
  if (kind === "annul") return ["annul", ...(first === "plain" ? [] : [omen(first)])];
  if (kind === "fracture") return ["fracturing-orb"];
  if (kind === "socket") return [RUNE[first]!, "artificers"];
  if (kind === "mark") return [MARK_ITEMS.find((m) => m.floor === Number(rest[0]))!.id];
  if (kind === "essence" || kind === "write") return [first, ...extras.map(omen)];
  const orb = GRADED[kind]?.[first];
  if (!orb) throw new Error(`simulator: ${id} is no currency`);
  return [orb, ...extras.map(omen)];
}

/** Minimum modifier levels, straight from the item texts. An item below its level can't take the orb. */
export const ORB_FLOOR: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  transmute: { base: 0, greater: 44, perfect: 70 },
  augment: { base: 0, greater: 44, perfect: 70 },
  regal: { base: 0, greater: 35, perfect: 50 },
  exalt: { base: 0, greater: 35, perfect: 50 },
  chaos: { base: 0, greater: 35, perfect: 50 },
};
const LICHES = ["amanamu", "kurgal", "ulaman"];

/** Why an item of this level can't take the currency; null when it can. */
function levelRefusal(kind: string, parts: readonly string[], ilvl: number, writes: readonly RealWrite[]): string | null {
  const [first = ""] = parts;
  const least = ORB_FLOOR[kind]?.[first] ?? (kind === "bone" && first === "a" ? ANCIENT_FLOOR : kind === "write" || kind === "essence" ? writes.find((w) => w.itemId === first)?.level ?? 0 : 0);
  if (ilvl < least) return `needs item level ${least}`;
  if (kind === "bone" && first === "g" && ilvl > GNAWED_MAX_ILVL) return `needs item level ${GNAWED_MAX_ILVL} or less`;
  if (kind === "bone" && ilvl < LICH_MIN_ILVL && parts.some((p) => LICHES.includes(p))) return `no lich mod below item level ${LICH_MIN_ILVL}`;
  const mark = kind === "mark" ? MARK_ITEMS.find((m) => m.floor === Number(first)) : undefined;
  return mark && (ilvl < mark.minIlvl || ilvl > mark.maxIlvl) ? `needs item level ${mark.minIlvl} to ${mark.maxIlvl}` : null;
}

const is = (item: Item, test: (s: Slot) => boolean): number => item.slots.filter(test).length;
const crafted = (s: Slot): boolean => s.kind === "mod" && s.crafted;
const buried = (s: Slot): boolean => s.kind === "hidden" || (s.kind === "mod" && s.desecrated);

/** Why the game would refuse this move on this item; null when it would not. */
function refusal(item: Item, kind: string, parts: readonly string[], writes: readonly RealWrite[]): string | null {
  const [free, locked, marks] = [room(item, "prefix") + room(item, "suffix"), is(item, isFixed), is(item, (s) => s.kind === "mark")];
  const needs = (rarity: Item["rarity"]): string | null => (item.rarity === rarity ? null : `needs rarity ${rarity}`);
  switch (kind) {
    case "transmute": return needs("N");
    case "augment": return needs("M") ?? (free > 0 ? null : "no room");
    case "regal": return needs("M");
    case "exalt": return needs("R") ?? (free >= (parts.includes("two") ? 2 : 1) ? null : "no room");
    case "chaos": return needs("R") ?? (item.slots.length > locked ? null : "nothing to remove");
    case "annul": return item.slots.length > locked && (parts[0] !== "light" || is(item, buried) === 1) ? null : "nothing to remove";
    case "fracture": return needs("R") ?? (locked + marks > 0 ? "a fractured or marked mod" : is(item, (s) => s.kind === "mod" && !s.desecrated) < FRACTURE_MIN_MODS ? "too few mods" : null);
    case "essence": case "write": {
      const w = writes.find((x) => x.itemId === parts[0]);
      if (!w) return "unknown essence";
      if (is(item, crafted) >= item.craftedCap) return "crafted limit";
      if (is(item, (s) => s.kind === "mod" && s.groups.some((g) => w.groups.includes(g))) > 0) return "its mod group is taken";
      return needs(kind === "essence" ? "M" : "R");
    }
    case "bone": return needs("R") ?? (is(item, buried) > 0 ? "one desecrated mod per item" : null);
    case "mark": return needs("R") ?? (locked > 0 ? "a fractured mod" : null);
    case "reforge": return marks === 0 ? "no mark" : locked > 0 ? "a fractured mod" : null;
    case "socket": return needs("R") ?? (item.sockets < 1 ? "no socket" : null);
    default: return "unknown action";
  }
}

/** What a mark takes the place of: a mod that shows and that no crafter put there (remarks.ts, ASSUMPTIONS). */
export function checkMarked(gone: Slot): void {
  if (gone.kind !== "mod" || gone.crafted) throw new Error(`simulator: ${gone.kind === "mod" ? "a crafted" : gone.kind === "hidden" ? "an unrevealed" : "a marked"} mod can't be marked`);
}

export function checkMove(item: Item, id: string, writes: readonly RealWrite[], ilvl: number): void {
  const [kind = "", ...rest] = id.split(".");
  // a mark's id goes on with the mod it replaces, everything else with omens
  const parts = kind === "mark" ? rest : rest.join(".").split("+");
  const why = levelRefusal(kind, parts, ilvl, writes) ?? refusal(item, kind, parts, writes);
  if (why) throw new Error(`simulator: ${id} is not legal: ${why}`);
}

/** No item can look like this, whatever was done to it. */
export function checkItem(item: Item, pool: PoolData, after: string, ilvl: number): void {
  const groups = item.slots.flatMap((s) => (s.kind === "mod" ? s.groups : []));
  const wrong = room(item, "prefix") < 0 || room(item, "suffix") < 0 ? "too many mods"
    : new Set(groups).size < groups.length ? "two mods of one group"
    : is(item, crafted) > item.craftedCap ? "too many crafted mods"
    : is(item, buried) > 1 ? "two desecrated mods"
    : item.slots.some((s) => s.kind === "mod" && !pool.cat.mods[s.modId]) ? "an unknown mod"
    : item.slots.some((s) => s.kind === "mod" && pool.cat.mods[s.modId]!.level > ilvl) ? "a mod above the item's level" : null;
  if (wrong) throw new Error(`simulator: ${after} leaves ${wrong}`);
}
