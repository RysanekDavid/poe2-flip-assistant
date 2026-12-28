import { TIER_FLOOR_DIV, type TierKey } from "../../../core/craftCostTier";
import { CURRENCY_ART } from "../../../lib/currencyArt";

/** Mirror of Kalandra, the entity catalog's icon_url. */
const MIRROR_ART =
  "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lEdXBsaWNhdGUiLCJzY2FsZSI6MSwicmVhbG0iOiJwb2UyIn1d/26bc31680e/CurrencyDuplicate.png";

export interface TierMeta {
  label: string;
  range: string;
  /** Currency art, repeated `stack` times; null for the incomplete-price group. */
  art: string | null;
  stack: number;
  /* Static class strings (Tailwind cannot see built names). The hues keep clear of the item rarity
     colours and of the green / yellow / red that mean profit here. */
  edge: string;
  text: string;
  chip: string;
}

const { budget, investment, endgame } = TIER_FLOOR_DIV;

export const TIER_META: Readonly<Record<TierKey, TierMeta>> = {
  starter: { label: "Starter", range: `under ${budget} div`, art: CURRENCY_ART.chaos, stack: 1, edge: "border-l-stone-400", text: "text-stone-300", chip: "border-stone-400/50" },
  budget: { label: "Budget", range: `${budget} to under ${investment} div`, art: CURRENCY_ART.div, stack: 1, edge: "border-l-teal-300", text: "text-teal-300", chip: "border-teal-300/50" },
  investment: { label: "Investment", range: `${investment} to under ${endgame} div`, art: CURRENCY_ART.div, stack: 3, edge: "border-l-violet-400", text: "text-violet-300", chip: "border-violet-400/50" },
  endgame: { label: "Endgame", range: `${endgame} div and up`, art: MIRROR_ART, stack: 1, edge: "border-l-pink-400", text: "text-pink-300", chip: "border-pink-400/50" },
  incomplete: { label: "Price incomplete", range: "a part has no price or no known count", art: null, stack: 0, edge: "border-l-neutral-600", text: "text-neutral-400", chip: "border-neutral-600" },
};
