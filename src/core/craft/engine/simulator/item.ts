import type { AffixSide, CraftCatalog } from "../../../tools/craftmoves/catalog";

/**
 * The simulator's own item: real modifiers with families, groups and levels instead of classes. It
 * shares DATA with the engine (catalog, weights, what the game's texts say) and none of its code, so a mistake
 * in the engine's outcome lists shows up as a disagreement.
 */

export interface RealMod {
  kind: "mod";
  side: AffixSide;
  modId: string;
  level: number;
  groups: readonly string[];
  crafted: boolean;
  desecrated: boolean;
  locked: boolean;
  /** What fractured it, for looking at finished items; no rule depends on it. */
  lockedBy?: "orb" | "mark";
}

export interface MarkSlot {
  kind: "mark";
  side: AffixSide;
  floor: number;
}

export interface HiddenMod {
  kind: "hidden";
  side: AffixSide;
  bone: "g" | "p" | "a";
  lich: string | null;
}

export type Slot = RealMod | MarkSlot | HiddenMod;

export interface Item {
  rarity: "N" | "M" | "R";
  slots: Slot[];
  maxPrefix: number;
  maxSuffix: number;
  craftedCap: number;
  sockets: number;
  reforged: boolean;
}

export const newItem = (): Item => ({ rarity: "N", slots: [], maxPrefix: 3, maxSuffix: 3, craftedCap: 1, sockets: 2, reforged: false });

export const isFixed = (s: Slot): boolean => s.kind === "mod" && s.locked;

export function room(item: Item, side: AffixSide): number {
  const limit = item.rarity === "R" ? (side === "prefix" ? item.maxPrefix : item.maxSuffix) : item.rarity === "M" ? 1 : 0;
  return limit - item.slots.filter((s) => s.side === side).length;
}

export interface PoolTier {
  modId: string;
  level: number;
  weight: number;
}

export interface PoolFamily {
  side: AffixSide;
  groups: readonly string[];
  lich: string | null;
  /** Lowest level first. */
  tiers: readonly PoolTier[];
}

/** The guaranteed mod of one essence or alloy. */
export interface RealWrite {
  itemId: string;
  modId: string;
  side: AffixSide;
  level: number;
  groups: readonly string[];
}

export interface PoolData {
  cat: CraftCatalog;
  families: readonly PoolFamily[];
}

export function pick<T>(list: readonly T[], weight: (x: T) => number, random: () => number): T {
  const total = list.reduce((n, x) => n + weight(x), 0);
  if (!(total > 0)) throw new Error("simulator: nothing to pick from");
  let left = random() * total;
  for (const x of list) {
    left -= weight(x);
    if (left < 0) return x;
  }
  return list[list.length - 1]!;
}

const evenly = <T>(list: readonly T[], random: () => number): T => pick(list, () => 1, random);

const taken = (item: Item, groups: readonly string[]): boolean => item.slots.some((s) => s.kind === "mod" && s.groups.some((g) => groups.includes(g)));

/** One tier per draw: the pool as a flat list, floors applied family by family. */
export function rollable(pool: PoolData, item: Item, sides: readonly AffixSide[], floor: number, keepAllBelowFloor: boolean): Array<PoolTier & { family: PoolFamily }> {
  return pool.families
    .filter((f) => f.lich == null && sides.includes(f.side) && room(item, f.side) > 0 && !taken(item, f.groups))
    .flatMap((family) => {
      const high = family.tiers.filter((t) => t.level >= floor);
      const left = high.length > 0 ? high : keepAllBelowFloor ? family.tiers : [family.tiers[family.tiers.length - 1]!];
      return left.map((t) => ({ ...t, family }));
    });
}

export function addMod(item: Item, tier: PoolTier, family: PoolFamily, flags: Partial<Pick<RealMod, "crafted" | "desecrated" | "locked" | "lockedBy">> = {}): void {
  item.slots.push({ kind: "mod", side: family.side, modId: tier.modId, level: tier.level, groups: family.groups, crafted: false, desecrated: false, locked: false, ...flags });
}

export function addRandomMod(pool: PoolData, item: Item, sides: readonly AffixSide[], floor: number, keepAll: boolean, random: () => number, flags: Partial<Pick<RealMod, "locked" | "lockedBy">> = {}): void {
  const tier = pick(rollable(pool, item, sides, floor, keepAll), (t) => t.weight, random);
  addMod(item, tier, tier.family, flags);
}

export const loose = (item: Item, side?: AffixSide): Slot[] => item.slots.filter((s) => !isFixed(s) && (side == null || s.side === side));

export function removeOne(item: Item, from: readonly Slot[], random: () => number): Slot {
  const gone = evenly(from, random);
  item.slots.splice(item.slots.indexOf(gone), 1);
  return gone;
}

/** What a reveal shows: families that are not on the item, never the same one twice. */
export function revealOptions(pool: PoolData, item: Item, hidden: HiddenMod, rules: { options: number; lichChance: number; floor: number; lichPossible: boolean; allNamed: boolean; keepAll: boolean }, random: () => number): Array<{ tier: PoolTier; family: PoolFamily }> {
  const out: Array<{ tier: PoolTier; family: PoolFamily }> = [];
  const free = (f: PoolFamily): boolean => f.side === hidden.side && !taken(item, f.groups) && !out.some((o) => o.family === f);
  for (let n = 0; n < rules.options; n++) {
    const lichMods = rules.lichPossible ? pool.families.filter((f) => f.lich != null && free(f)) : [];
    const named = lichMods.filter((f) => f.lich === hidden.lich);
    const ordinary = rollable(pool, item, [hidden.side], rules.floor, rules.keepAll).filter((t) => free(t.family));
    const guaranteed = (n === 0 || (rules.allNamed && hidden.lich != null)) && lichMods.length > 0;
    if (guaranteed || (lichMods.length > 0 && random() < rules.lichChance) || ordinary.length === 0) {
      if (lichMods.length === 0) break;
      const family = evenly(guaranteed && hidden.lich != null && named.length > 0 ? named : lichMods, random);
      out.push({ family, tier: family.tiers[0]! });
    } else {
      const tier = pick(ordinary, (t) => t.weight, random);
      out.push({ family: tier.family, tier });
    }
  }
  return out;
}
