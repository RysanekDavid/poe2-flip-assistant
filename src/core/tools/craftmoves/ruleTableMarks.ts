import type { AffixSide } from "./catalog";
import type { ItemState } from "./classify";
import { all, isRare, needRemovable, PASS, type Block } from "./rulePredicates";
import { KB, type MoveRule, type Verdict } from "./ruleTypes";

/**
 * Forgemarks, the reforge and the runes crafting needs (KB §9c, §7). Kept apart from ALL_RULES: a
 * pasted item does not say how many marks or free sockets it has, so the page can't offer these yet.
 * The craft engine knows both and is tested against them.
 */

export interface MarkableState extends ItemState {
  /** Unfinished marks on the item. They hold a slot and are ordinary targets for a removal. */
  marks: number;
  freeSockets: number;
}

export interface MarkRule extends Pick<MoveRule, "id" | "label" | "requires" | "effect" | "notes" | "source" | "verified"> {
  /** `side`: where the mod to mark sits, for the mark rules. */
  check: (s: MarkableState, side?: AffixSide) => Verdict;
}

const S9 = `${KB} §9c`;

const noFracturedMod = (s: ItemState): Block => (s.slots.fractured > 0 ? { block: `an item with a fractured mod takes no Forgemark and is not reforged again (${S9})` } : null);

/** A crafted or unrevealed mod has never been shown being marked, so neither counts as markable. */
function needMarkable(s: MarkableState, side?: AffixSide): Block {
  const markable = s.affixes.filter((a) => (side == null || a.side === side) && a.kind !== "crafted" && !a.unrevealed && !a.fractured).length;
  return markable > 0 ? null : { block: "no mod a Forgemark is known to work on" };
}

function levelWithin(s: ItemState, min: number, max: number): Block {
  if (s.ilvl == null) return { block: "item level unknown" };
  return s.ilvl < min || s.ilvl > max ? { block: `needs an item level from ${min} to ${max}, has ${s.ilvl}` } : null;
}

const forgemark = (id: string, label: string, floor: number, maxIlvl: number): MarkRule => ({
  id: `mark-${id}`,
  label,
  requires: `rare weapon or quiver, item level ${floor > 0 ? `${floor}+` : `up to ${maxIlvl}`}, no fractured mod`,
  effect: "replaces a mod you choose with an unfinished mark; the Reforging Bench later turns it into a random fractured mod",
  notes: [floor > 0 ? `the reforge can't roll tiers below modifier level ${floor} (soft floor)` : "no floor"],
  source: S9,
  verified: true,
  check: (s, side) => (isRare(s) ? all([noFracturedMod(s), levelWithin(s, floor, maxIlvl), needMarkable(s, side)]) : null),
});

const freeSocket = (s: MarkableState): Block => (s.freeSockets > 0 ? null : { block: "needs an empty augment socket; the rune stays in it for good" });

export const MARK_RULES: readonly MarkRule[] = [
  forgemark("crimson", "Crimson Iron", 0, 64),
  forgemark("sanguine", "Sanguine Iron", 35, 100),
  forgemark("sovereign", "Sovereign Iron", 50, 100),
  {
    id: "reforge",
    label: "Reforging Bench",
    requires: "rare with at least one Forgemark and no fractured mod",
    effect: "turns every mark into a random fractured mod at once — possible once per item",
    source: S9,
    verified: true,
    check: (s) => (isRare(s) ? all([noFracturedMod(s), s.marks > 0 ? null : { block: "no Forgemark on the item" }]) : null),
  },
  {
    id: "socket-astrid",
    label: "Astrid's Creativity",
    requires: "an empty augment socket, none of these on the item yet",
    effect: "the item can hold one more crafted mod; the rune can't be removed or replaced",
    source: `${KB} §7`,
    verified: true,
    check: (s) => all([freeSocket(s), s.craftedCap > 1 ? { block: "the item already has Astrid's Creativity" } : null]),
  },
  {
    id: "socket-serle",
    label: "Serle's Triumph",
    requires: "an empty augment socket, none of these on the item yet",
    effect: "one more suffix; the rune can't be removed or replaced",
    source: S9,
    verified: true,
    check: (s) => all([freeSocket(s), (s.capacity?.s ?? 0) > 3 ? { block: "the item already has a fourth suffix" } : null], PASS),
  },
];

/** The write itself: a Perfect Essence or alloy whose own side is full can only take a mod of that side. */
export function replacingWriteCheck(s: ItemState, side: AffixSide): Verdict {
  const open = side === "prefix" ? s.openPrefixes : s.openSuffixes;
  if (open == null) return { block: "open slots unknown" };
  return all([open === 0 ? needRemovable(s, 1, side) : needRemovable(s, 1)]);
}
