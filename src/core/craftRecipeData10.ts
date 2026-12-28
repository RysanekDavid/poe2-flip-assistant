import { MATS } from "./craftMaterials";
import { GUIDES_11 } from "./craftGuideData11";
import type { CraftRecipe } from "./craftRecipes";
import { ALL_PREVIEWS as PREVIEWS } from "./craftPreview/allPreviews";

/**
 * Tenth batch: the 1.0 Lightning Arrow Deadeye wave (game data 1.0.1). qtyPerAttempt is the
 * expected use per BOUGHT BASE; where a creator states no count it is our estimate and says so.
 * Provenance and durability: craftProvenanceData4.ts.
 */

/**
 * The Spirit loop stops on the first hit and gives up after `cap` reveals. `perReveal` is the
 * cautious end of the creator's "1 in 20-25 per reveal".
 */
export const SPIRIT_LOOP = { perReveal: 1 / 25, cap: 25 } as const;

const SPIRIT_HIT = 1 - (1 - SPIRIT_LOOP.perReveal) ** SPIRIT_LOOP.cap;
// mean reveals of a capped stop-on-first-hit loop: (1 − (1−p)^cap) / p, not the cap itself
const SPIRIT_REVEALS = Math.round(SPIRIT_HIT / SPIRIT_LOOP.perReveal);

export const RECIPES_10: CraftRecipe[] = [
  // 1) Physical bow (Fubgun). hitRate 0.33: attack speed is one of the three Amanamu suffixes the
  //    Liege-forced reveal can give — an even split, one bone, no retries counted. No attempts are
  //    stated (he made one bow), so this is the cautious end, not a measured rate.
  {
    key: "bow_phys_abrasion_amanamu",
    domain: "weapon",
    label: "Bow · phys + +2 Attack Skills (Deadeye)",
    base: {
      label: "Magic bow · 155%+ Physical Damage",
      category: "weapon.bow",
      rarity: "magic",
      ilvlMin: 81,
      stats: [{ text: "#% increased Physical Damage", min: 155 }],
      note: "MAGIC Warmonger, Guardian or Obliterator Bow, ilvl 81+, 155%+ Physical Damage and no suffix. The search cannot filter the base type or an empty suffix — check both on the listing.",
    },
    result: {
      label: "Rare bow · 360+ pdps with attack speed",
      category: "weapon.bow",
      rarity: "rare",
      ilvlMin: 81,
      pdpsMin: 360,
      stats: [
        { text: "#% increased Physical Damage", min: 155, tier: 1 },
        { text: "#% increased Attack Speed (Local)", min: 12, tier: 1 },
      ],
      note: "Valued from instant-buyout comparables: rare bows with 155%+ Physical Damage, 12%+ attack speed and 360+ physical DPS. The +2 Attack Skills suffix is not searched, so the price leans low.",
    },
    materials: [
      { material: MATS.greaterEssenceAbrasion, qtyPerAttempt: 1, note: "Crafted Adds (16-24) to (28-42) Physical Damage." },
      { material: MATS.omenGreaterExaltation, qtyPerAttempt: 1 },
      { material: MATS.omenDextralExaltation, qtyPerAttempt: 1 },
      { material: MATS.greaterExalted, qtyPerAttempt: 1, note: "Two suffixes under the two omens." },
      { material: MATS.artificers, qtyPerAttempt: 2, note: "Two sockets." },
      { material: MATS.astridsCreativity, qtyPerAttempt: 1, note: "Allows the second crafted modifier; socket-bound." },
      { material: MATS.omenDextralCrystallisation, qtyPerAttempt: 1, note: "Keeps the essence off the prefixes." },
      { material: MATS.perfectEssenceBattle, qtyPerAttempt: 1, note: "+2 to Level of all Attack Skills." },
      { material: MATS.omenTheLiege, qtyPerAttempt: 1, note: "Forces an Amanamu modifier." },
      { material: MATS.omenDextralNecromancy, qtyPerAttempt: 1, note: "Puts the desecration on a suffix." },
      { material: MATS.preservedJawbone, qtyPerAttempt: 1, note: "One reveal; retries are not counted here or in the hit rate." },
      { material: MATS.greaterIronRune, qtyPerAttempt: 1 },
      { material: MATS.masterworkRune, qtyPerAttempt: 1 },
      { material: MATS.divine, qtyPerAttempt: 1 },
    ],
    hitRate: 0.33,
    guide: GUIDES_11.bow_phys_abrasion_amanamu!,
    preview: PREVIEWS.bow_phys_abrasion_amanamu,
  },

  // 2) +3 projectile Spirit amulet (XTheFarmerX). hitRate 0.64: the chance of Spirit 43+ before the
  //    25-reveal stop. The bill pays the mean reveals of that same loop (16), not all 25.
  {
    key: "amulet_plus3_spirit_loop",
    domain: "jewellery",
    label: "Amulet · +3 projectile + Spirit, desecration loop",
    base: {
      label: "Rare amulet · +3 Projectile Skills (not fractured)",
      category: "accessory.amulet",
      rarity: "rare",
      ilvlMin: 75, // +3 to Level of all Projectile Skills is modifier level 75 (RePoE)
      stats: [
        { text: "# to Level of all Projectile Skills", min: 3 },
        { text: "# Suffix Modifiers", max: 1, group: "pseudo" },
      ],
      note: "Rare amulet whose only suffix is +3 Projectile Skills (two open), not fractured, not corrupted, no desecrated modifier on either side. The search filters the suffix count only: check the rest, and skip the base types with fewer than 3 + 3 slots.",
    },
    result: {
      label: "Rare amulet · +3 Projectile + Spirit 43+",
      category: "accessory.amulet",
      rarity: "rare",
      ilvlMin: 75,
      stats: [
        { text: "# to Level of all Projectile Skills", min: 3, tier: 1 },
        { text: "# to Spirit", min: 43, tier: 1 },
      ],
      note: "Valued from instant-buyout comparables: rare amulets with +3 Projectile Skills and 43+ Spirit. Resistances are not searched — the hit rate is about Spirit only — so a well-rolled one can sell for more.",
    },
    materials: [
      { material: MATS.omenGreaterExaltation, qtyPerAttempt: 1, note: "Fills the two open suffixes with one orb." },
      { material: MATS.omenDextralExaltation, qtyPerAttempt: 1 },
      { material: MATS.greaterExalted, qtyPerAttempt: 1 },
      { material: MATS.omenSinistralExaltation, qtyPerAttempt: 3, note: "Our estimate, cautious end: all three prefixes to add." },
      { material: MATS.exalted, qtyPerAttempt: 3, note: "Our estimate, cautious end: all three prefixes to add." },
      { material: MATS.auricGold, qtyPerAttempt: 2, note: "One Forgemark per prefix, then one reforge." },
      { material: MATS.omenSinistralNecromancy, qtyPerAttempt: SPIRIT_REVEALS, note: "One per reveal: 16 on average when you stop on Spirit or after 25." },
      { material: MATS.preservedCollarbone, qtyPerAttempt: SPIRIT_REVEALS, note: "One per reveal." },
      { material: MATS.runicAlloy, qtyPerAttempt: SPIRIT_REVEALS - 1, note: "A reset before every reveal but the first: (6-10)% increased maximum Runic Ward." },
      { material: MATS.adaptiveCatalyst, qtyPerAttempt: 20, note: "20% attribute quality — worst-case count." },
    ],
    hitRate: Math.round(SPIRIT_HIT * 100) / 100,
    guide: GUIDES_11.amulet_plus3_spirit_loop!,
    preview: PREVIEWS.amulet_plus3_spirit_loop,
  },
];
