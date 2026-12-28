import { ARMOUR_PREVIEWS } from "./armourPreviews";
import { HOT_PREVIEWS } from "./hotPreviews";
import { JEWEL_PREVIEWS } from "./jewelPreviews";
import { JEWELLERY_PREVIEWS } from "./jewelleryPreviews";
import type { RecipePreview } from "./schema";
import { WEAPON_PREVIEWS } from "./weaponPreviews";

/** Every recipe preview by recipe key; the recipe data files index into it, so a missing one is a type error. */
export const ALL_PREVIEWS = {
  ...WEAPON_PREVIEWS,
  ...ARMOUR_PREVIEWS,
  ...JEWELLERY_PREVIEWS,
  ...JEWEL_PREVIEWS,
  ...HOT_PREVIEWS,
} as const satisfies Record<string, RecipePreview>;
