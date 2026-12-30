import type { AffixSide } from "../../tools/craftmoves/catalog";

/**
 * Vocabulary of the craft engine. An item is a small abstract state; an action is ONE use of a
 * currency (with its omens) and carries every outcome it can have, misses included. Nothing here
 * knows a recipe: the solver only sees states, costs and probabilities.
 */

/** What a close call can hang on, and which parts of an answer it can change. */
export const READING_CAUSES = ["odds", "price", "trade-time", "rule"] as const;
export type ReadingCause = (typeof READING_CAUSES)[number];
export const ANSWER_PARTS = ["start", "first-action", "verdict"] as const;
export type AnswerPart = (typeof ANSWER_PARTS)[number];

export type Rarity = "N" | "M" | "R";

/**
 * One occupied affix slot, written as a short token so equal states get equal keys:
 *   "pp2"      an ordinary mod of class `pp2`
 *   "al:c"     flags after the colon: c crafted, d desecrated, l locked (fractured)
 *   "@50"      an unfinished mark whose reforge has modifier-level floor 50
 *   "?pa"      an unrevealed desecrated mod: bone (g/p/a) and lich (-/a/k/u)
 */
export type SlotToken = string;

/**
 * One side of an item. Interned: the same tokens are always the same object, so a state compares by
 * two ids and an edit is a lookup. A solve touches millions of states; copying arrays would not do.
 */
export interface Side {
  id: number;
  /** Canonical (sorted) order. */
  tokens: readonly SlotToken[];
}

export interface EngineState {
  rarity: Rarity;
  prefix: Side;
  suffix: Side;
  /** Rare affix limits. In the state because a rune can add a suffix (Serle's Triumph). */
  maxPrefix: number;
  maxSuffix: number;
  /** Crafted mods the item may hold: one, two with Astrid's Creativity. */
  craftedCap: number;
  /** Augment sockets still free for a rune that crafting needs. */
  sockets: number;
  /** The Reforging Bench has been used. Marks need an item without fractured mods, so it is once. */
  reforged: boolean;
}

export type BoneTier = "g" | "p" | "a";
export type Lich = "amanamu" | "kurgal" | "ulaman";

export type SlotInfo =
  | { kind: "mod"; classId: string; crafted: boolean; desecrated: boolean; locked: boolean }
  | { kind: "mark"; floor: number }
  | { kind: "unrevealed"; bone: BoneTier; lich: Lich | null };

export interface MaterialUse {
  /** poe.ninja exchange id, the key prices are looked up by. */
  id: string;
  label: string;
  qty: number;
}

/** Outcomes the game rolls and the crafter must live with. */
export interface RolledResult {
  kind: "rolled";
  outcomes: ReadonlyArray<{ p: number; state: EngineState }>;
}

/**
 * The Well of Souls: the game rolls WHICH options are offered, the crafter picks one. `sets[i].mask`
 * is a bit set over `options`, so a set offers exactly those. `reroll` lists what replacing the
 * whole set costs: possible once, it draws a fresh set the same way and spends its material only then.
 */
export interface OfferedResult {
  kind: "offered";
  options: readonly EngineState[];
  sets: ReadonlyArray<{ mask: number; p: number }>;
  reroll: readonly MaterialUse[] | null;
}

export type ActionResult = RolledResult | OfferedResult;

export const ACTION_KINDS = [
  "transmute", "augment", "regal", "exalt", "annul", "chaos", "fracture", "essence", "perfect-essence", "alloy",
  "bone", "reveal", "mark", "reforge", "socket",
] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];

export interface EngineAction {
  /** Stable, self-describing id: "exalt.perfect+greater+dextral". The simulator replays from it. */
  id: string;
  kind: ActionKind;
  label: string;
  materials: readonly MaterialUse[];
  result: ActionResult;
}

export type { AffixSide };
