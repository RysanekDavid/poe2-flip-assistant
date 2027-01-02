/**
 * poe.ninja exchange `type` (what price_snapshots.category stores) → the word a player uses, the
 * URL slug and the item whose art stands for the category. Client-safe (no node imports): the
 * route builds the rail from it, and the Prices tool validates `?cat=` against that rail.
 *
 * Labels for types the poller no longer fetches stay here: their rows live out the 30-day retention.
 *
 * Order follows poe.ninja's own economy rail, so a player moving between the two finds things in
 * the same place. ninja's taxonomy differs from the in-game labels (Breach = catalysts, Ritual =
 * omens, Abyss = abyssal bones, Delirium = liquid emotions).
 */
export interface EconomyCategory {
  /** poe.ninja exchange type, as stored in price_snapshots.category. */
  type: string;
  /** URL value of ?cat=. */
  slug: string;
  label: string;
  /** ninja item id whose icon represents the category; null (or absent from the data) → the priciest item's icon. */
  iconItemId: string | null;
}

export const ECONOMY_CATEGORIES: readonly EconomyCategory[] = [
  { type: "Currency", slug: "currency", label: "Currency", iconItemId: "divine" },
  { type: "Fragments", slug: "fragments", label: "Fragments", iconItemId: "the-trialmasters-reliquary-key" },
  { type: "Abyss", slug: "abyssal-bones", label: "Abyssal Bones", iconItemId: "preserved-cranium" },
  { type: "UncutGems", slug: "uncut-gems", label: "Uncut Gems", iconItemId: "uncut-skill-gem-20" },
  { type: "Essences", slug: "essences", label: "Essences", iconItemId: "essence-of-hysteria" },
  { type: "SoulCores", slug: "soul-cores", label: "Soul Cores", iconItemId: "xopecs-soul-core-of-power" },
  { type: "Idols", slug: "idols", label: "Idols", iconItemId: "fox-idol" },
  { type: "Runes", slug: "runes", label: "Runes", iconItemId: "perfect-stone-rune" },
  { type: "Ritual", slug: "omens", label: "Omens", iconItemId: "omen-of-whittling" },
  { type: "Expedition", slug: "expedition", label: "Expedition", iconItemId: "expedition-logbook" },
  { type: "Delirium", slug: "liquid-emotions", label: "Liquid Emotions", iconItemId: "potent-liquid-ferocity" },
  { type: "Breach", slug: "catalysts", label: "Catalysts", iconItemId: "sibilant-catalyst" },
  { type: "Verisium", slug: "verisium", label: "Verisium", iconItemId: "celestial-alloy" },
];

/**
 * Items a player looks for elsewhere than poe.ninja files them: item id → our category type.
 * Omen of Light works on Desecrated modifiers only, so it sits with the bones that add them.
 */
export const ITEM_CATEGORY_OVERRIDES: ReadonlyMap<string, string> = new Map([["omen-of-light", "Abyss"]]);

export const DEFAULT_CATEGORY_SLUG = "currency";

/** ?cat= of the market overview, which is a view beside the categories and not one of them. */
export const OVERVIEW_SLUG = "overview";

/**
 * Where a stored type nobody labelled lands: a new poller type, or a retired one whose label was
 * dropped. One unnamed type must not take the whole overview down; the builder warns instead.
 */
export const OTHER_CATEGORY: EconomyCategory = { type: "Other", slug: "other", label: "Other", iconItemId: null };

/** The label of a stored type, or null when nobody labelled it (the caller files it under Other). */
export function economyCategory(type: string): EconomyCategory | null {
  return ECONOMY_CATEGORIES.find((c) => c.type === type) ?? null;
}
