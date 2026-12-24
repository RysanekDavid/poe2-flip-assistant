import { essence, junkP, junkS, mod, target } from "./lines";
import type { RecipePreview } from "./schema";

/** Jewel previews — see weaponPreviews.ts for the conventions. Jewels hold 2 + 2. */

const timeLostRadius: RecipePreview = {
  base: "Time-Lost Sapphire",
  ilvl: 80,
  start: { rarity: "Rare", lines: [mod("JewelRadiusLargeSize"), junkP("p1"), junkS("s1"), junkS("s2")] },
  steps: [
    { step: 1, fracture: "JewelRadiusLargeSize", miss: { fracture: "s1" } },
    { step: 2, remove: ["p1", "s1", "s2"], add: [target("JewelRadiusNotableEffectNew")] },
  ],
};

const liquidFear: RecipePreview = {
  base: "Emerald",
  ilvl: 80,
  start: {
    rarity: "Rare",
    lines: [mod("JewelProjectileDamage"), mod("JewelAttackDamage"), mod("JewelAttackSpeed"), junkS()],
  },
  steps: [
    {
      step: 1,
      remove: ["junk-s"],
      add: [essence("JewelCriticalDamage")],
      miss: { remove: ["JewelAttackSpeed"], add: [essence("JewelCriticalDamage")] },
    },
  ],
};

export const JEWEL_PREVIEWS = {
  jewel_timelost_fractured_radius: timeLostRadius,
  jewel_liquid_fear_4mod_budget: liquidFear,
} as const satisfies Record<string, RecipePreview>;
