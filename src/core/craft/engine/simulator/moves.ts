import type { AffixSide } from "../../../tools/craftmoves/catalog";
import { ANCIENT_FLOOR, LICH_MIN_ILVL, type RuleOptions } from "../ruleOptions";
import { checkItem, checkMarked, checkMove, ORB_FLOOR } from "./ledger";
import { addRandomMod, isFixed, loose, removeOne, room, type HiddenMod, type Item, type PoolData, type RealMod, type RealWrite, type Slot } from "./item";

/** Carries out one action, named by its id, on a real item. Reveals are handled by the runner. */

export interface MoveWorld {
  pool: PoolData;
  writes: readonly RealWrite[];
  rules: RuleOptions;
  ilvl: number;
  random: () => number;
  /** Class of a slot, only to find the mod an action names. */
  tokenOf: (s: Slot) => string;
}

const BOTH: readonly AffixSide[] = ["prefix", "suffix"];

const sideIn = (parts: readonly string[]): AffixSide | undefined => (parts.includes("sinistral") ? "prefix" : parts.includes("dextral") ? "suffix" : undefined);

/** `side`: where an Erasure omen beside Omen of Whittling limits the removal to. */
function lowest(item: Item, side: AffixSide | undefined, random: () => number): Slot {
  const level = (s: Slot): number => (s.kind === "mod" ? s.level : 1);
  const from = loose(item, side);
  const min = Math.min(...from.map(level));
  return removeOne(item, from.filter((s) => level(s) === min), random);
}

function write(w: MoveWorld, item: Item, id: string, side: AffixSide | undefined, isEssence: boolean): void {
  const what = w.writes.find((x) => x.itemId === id);
  if (!what) throw new Error(`simulator: unknown essence ${id}`);
  if (isEssence) item.rarity = "R";
  else removeOne(item, loose(item, room(item, what.side) === 0 ? what.side : side), w.random);
  item.slots.push({ kind: "mod", side: what.side, modId: what.modId, level: what.level, groups: what.groups, crafted: true, desecrated: false, locked: false });
}

function desecrate(w: MoveWorld, item: Item, tier: HiddenMod["bone"], side: AffixSide | undefined, lich: string | null): void {
  const full = BOTH.every((s) => room(item, s) === 0);
  let at: AffixSide;
  if (full) at = removeOne(item, loose(item, side), w.random).side;
  else {
    const open = BOTH.filter((s) => room(item, s) > 0 && (side == null || s === side));
    at = open[Math.floor(w.random() * open.length)]!;
  }
  item.slots.push({ kind: "hidden", side: at, bone: tier, lich });
}

function reforge(w: MoveWorld, item: Item): void {
  const marks = item.slots.filter((s) => s.kind === "mark");
  item.slots = item.slots.filter((s) => s.kind !== "mark");
  for (const m of marks) addRandomMod(w.pool, item, w.rules.reforgeSide === "same" ? [m.side] : BOTH, m.floor, w.rules.softFloor === "all-tiers", w.random, { locked: true, lockedBy: "mark" });
  item.reforged = true;
}

function mark(w: MoveWorld, item: Item, floor: number, side: AffixSide, token: string): void {
  const at = item.slots.findIndex((s) => s.side === side && w.tokenOf(s) === token);
  if (at < 0) throw new Error(`simulator: no ${token} to mark`);
  checkMarked(item.slots[at]!);
  item.slots[at] = { kind: "mark", side, floor };
}

function orb(w: MoveWorld, item: Item, kind: string, parts: readonly string[]): void {
  const floor = ORB_FLOOR[kind]![parts[0]!]!;
  const side = sideIn(parts);
  if (kind === "transmute") item.rarity = "M";
  if (kind === "regal") item.rarity = "R";
  if (kind === "chaos") {
    if (parts.includes("whittling")) lowest(item, side, w.random);
    else removeOne(item, loose(item, side), w.random);
  }
  const sides = kind === "exalt" && side ? [side] : BOTH;
  for (let n = 0; n < (parts.includes("two") ? 2 : 1); n++) addRandomMod(w.pool, item, sides, floor, w.rules.softFloor === "all-tiers", w.random);
}

function fracture(w: MoveWorld, item: Item): void {
  const from = item.slots.filter((s): s is RealMod => s.kind === "mod" && !s.desecrated && !isFixed(s));
  const hit = from[Math.floor(w.random() * from.length)]!;
  hit.locked = true;
  hit.lockedBy = "orb";
}

/** `id` is the engine's action id: "<kind>.<grade>+<omen>+...". Refuses what the game would refuse. */
export function perform(w: MoveWorld, item: Item, id: string): void {
  checkMove(item, id, w.writes, w.ilvl);
  carryOut(w, item, id);
  checkItem(item, w.pool, id, w.ilvl);
}

function carryOut(w: MoveWorld, item: Item, id: string): void {
  const [kind = "", ...rest] = id.split(".");
  const tail = rest.join(".");
  const parts = tail.split("+");
  switch (kind) {
    case "transmute": case "augment": case "regal": case "exalt": case "chaos":
      return orb(w, item, kind, parts);
    case "annul":
      removeOne(item, parts[0] === "light" ? loose(item).filter((s) => s.kind === "hidden" || (s.kind === "mod" && s.desecrated)) : loose(item, sideIn(parts)), w.random);
      return;
    case "fracture":
      return fracture(w, item);
    case "essence": case "write":
      return write(w, item, parts[0]!, sideIn(parts), kind === "essence");
    case "bone":
      return desecrate(w, item, parts[0] as HiddenMod["bone"], sideIn(parts), parts.find((p) => ["amanamu", "kurgal", "ulaman"].includes(p)) ?? null);
    case "mark":
      return mark(w, item, Number(rest[0]), rest[1] as AffixSide, rest.slice(2).join("."));
    case "reforge":
      return reforge(w, item);
    case "socket":
      item.sockets -= 1;
      if (tail === "astrid") item.craftedCap = 2;
      else item.maxSuffix += 1;
      return;
    default:
      throw new Error(`simulator: unknown action ${id}`);
  }
}

export const revealRules = (w: MoveWorld, h: HiddenMod, options: number, lichChance: number): { options: number; lichChance: number; floor: number; lichPossible: boolean; allNamed: boolean; keepAll: boolean } => ({
  options,
  lichChance,
  floor: h.bone === "a" ? ANCIENT_FLOOR : 0,
  lichPossible: h.bone !== "g" && w.ilvl >= LICH_MIN_ILVL,
  allNamed: w.rules.lichOptions === 3,
  keepAll: w.rules.softFloor === "all-tiers",
});
