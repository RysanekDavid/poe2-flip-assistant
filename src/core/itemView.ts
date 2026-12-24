/**
 * One item as the shared in-game style window draws it. Plain data with no catalog behind it, so the
 * server can resolve a recipe preview into it and the browser never loads the craft catalog.
 */

export type ItemRarity = "Normal" | "Magic" | "Rare" | "Unique";
export type AffixSide = "prefix" | "suffix" | "any";

/** How a modifier got on the item. "junk" = any unwanted mod, "hidden" = unrevealed desecrated. */
export type LineOrigin = "explicit" | "fractured" | "crafted" | "desecrated" | "junk" | "hidden";

export interface ItemViewLine {
  key: string; // stable across states of one item — the new / gone diff is keyed on it
  side: AffixSide;
  origin: LineOrigin;
  text: string; // "\n" separates the lines of a hybrid modifier
  tier: { rank: number; of: number } | null; // counts up from the lowest tier, like the game
  target: boolean; // the outcome you are after, not a guaranteed one
}

export interface ItemViewProperty {
  label: string;
  value: string;
  augmented?: boolean;
}

export interface ItemView {
  name: string | null; // unique / listing name; null for crafted items (only the base is known)
  baseName: string;
  itemClass: string;
  rarity: ItemRarity;
  ilvl: number | null;
  properties: ItemViewProperty[];
  quality: number;
  qualityNote: string | null; // which catalyst the quality is, when it is not plain quality
  sockets: number;
  augments: string[]; // effects of socketed runes
  implicits: string[];
  lines: ItemViewLine[];
  open: { prefix: number; suffix: number } | null; // null: the limit is unknown, show nothing
  corrupted: boolean;
  sanctified: boolean;
}

/** A recipe's item through the craft: what you buy, then every guide step that changes it. */
export interface ResolvedPreview {
  base: ItemView;
  /** True when the recipe names a class, not one base type — the window says "example base". */
  exampleBase: boolean;
  steps: { step: number; after: ItemView; miss: ItemView | null }[];
  finished: ItemView;
}
