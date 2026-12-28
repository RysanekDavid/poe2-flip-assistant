import { GUIDES_12 } from "./craftGuideData12";
import { MATS } from "./craftMaterials";
import { ALL_PREVIEWS as PREVIEWS } from "./craftPreview/allPreviews";
import type { CraftRecipe, RecipeMaterialLine } from "./craftRecipes";

/**
 * Eleventh batch: weapons many characters wear and no recipe covered (game data 1.0.1).
 * qtyPerAttempt is one pass per BOUGHT BASE: resets and rerolls are neither billed nor counted in
 * the hit rate. 0.8 = every searched modifier is certain, shaded for the unsearched random ones.
 * Provenance: craftProvenanceData5.ts.
 */

const one = (material: RecipeMaterialLine["material"], note?: string): RecipeMaterialLine => ({ material, qtyPerAttempt: 1, ...(note ? { note } : {}) });

const ONE_REVEAL = "One reveal; resets are not counted here or in the hit rate.";

/** The bill of the shared Abrasion + Battle route (attackLevels in craftGuideData12.ts). */
const ATTACK_LEVELS_BILL: RecipeMaterialLine[] = [
  one(MATS.aug, "Only when the base has no suffix."),
  one(MATS.greaterEssenceAbrasion, "Crafted Adds (21-32) to (36-54) Physical Damage."),
  { material: MATS.artificers, qtyPerAttempt: 2, note: "Two sockets." },
  one(MATS.astridsCreativity, "Allows the second crafted modifier; it stays in the item."),
  one(MATS.omenDextralCrystallisation, "Keeps the essence off the prefixes."),
  one(MATS.perfectEssenceBattle, "+3 to Level of all Attack Skills."),
  one(MATS.omenSinistralNecromancy),
  one(MATS.ancientJawbone, ONE_REVEAL),
  one(MATS.omenGreaterExaltation),
  one(MATS.greaterExalted, "Two suffixes under the omen."),
  { material: MATS.whetstone, qtyPerAttempt: 20, note: "20% quality, worst-case count." },
  one(MATS.greaterIronRune),
  one(MATS.masterworkRune),
];

export const RECIPES_11: CraftRecipe[] = [
  {
    key: "sword_2h_phys_attack_levels",
    domain: "weapon",
    label: "Two-hand sword · phys + +3 Attack Skills",
    base: {
      label: "Magic two-hand sword · 155%+ Physical Damage",
      category: "weapon.twosword",
      rarity: "magic",
      ilvlMin: 75,
      stats: [{ text: "#% increased Physical Damage", min: 155 }],
      note: "MAGIC Greatsword, ilvl 75+, without + to Level of all Melee Skills. The search cannot filter the base type here: check it on the listing.",
    },
    result: {
      label: "Rare two-hand sword · 500+ pdps, +3 Attack Skills",
      category: "weapon.twosword",
      rarity: "rare",
      ilvlMin: 75,
      pdpsMin: 500,
      stats: [
        { text: "#% increased Physical Damage", min: 155, tier: 2 }, // the pdps floor already implies it
        { text: "# to Level of all Attack Skills", min: 3, tier: 1 },
      ],
      note: "Valued from rare two-hand swords with 155%+ Physical Damage, +3 Attack Skills and 500+ physical DPS. Attack speed is not searched, so well-rolled comparables can pull the price up.",
    },
    materials: ATTACK_LEVELS_BILL,
    hitRate: 0.8,
    guide: GUIDES_12.sword_2h_phys_attack_levels!,
    preview: PREVIEWS.sword_2h_phys_attack_levels,
  },
  {
    key: "crossbow_phys_attack_levels",
    domain: "weapon",
    label: "Crossbow · phys + +3 Attack Skills",
    base: {
      label: "Magic crossbow · 155%+ Physical Damage",
      category: "weapon.crossbow",
      rarity: "magic",
      ilvlMin: 75,
      stats: [{ text: "#% increased Physical Damage", min: 155 }],
      note: "MAGIC Siege or Gemini Crossbow, ilvl 75+, without + to Level of all Projectile Skills. The search cannot filter the base type here: check it on the listing.",
    },
    result: {
      label: "Rare crossbow · 480+ pdps, +3 Attack Skills",
      category: "weapon.crossbow",
      rarity: "rare",
      ilvlMin: 75,
      pdpsMin: 480,
      stats: [
        { text: "#% increased Physical Damage", min: 155, tier: 2 }, // the pdps floor already implies it
        { text: "# to Level of all Attack Skills", min: 3, tier: 1 },
      ],
      note: "Valued from rare crossbows with 155%+ Physical Damage, +3 Attack Skills and 480+ physical DPS. Attack speed is not searched, so well-rolled comparables can pull the price up.",
    },
    materials: ATTACK_LEVELS_BILL,
    hitRate: 0.8,
    guide: GUIDES_12.crossbow_phys_attack_levels!,
    preview: PREVIEWS.crossbow_phys_attack_levels,
  },
  {
    key: "dagger_phys_haste",
    domain: "weapon",
    label: "Dagger · phys + attack speed",
    base: {
      label: "Magic dagger · 155%+ Physical Damage",
      category: "weapon.dagger",
      rarity: "magic",
      ilvlMin: 75,
      stats: [{ text: "#% increased Physical Damage", min: 155 }],
      note: "MAGIC Plate Piercer or Storm Dagger, ilvl 75+, without attack speed. The search cannot filter the base type or the missing attack speed: check both on the listing.",
    },
    result: {
      label: "Rare dagger · 320+ pdps with attack speed",
      category: "weapon.dagger",
      rarity: "rare",
      ilvlMin: 75,
      pdpsMin: 320,
      stats: [
        { text: "#% increased Physical Damage", min: 155, tier: 2 }, // the pdps floor already implies it
        { text: "#% increased Attack Speed (Local)", min: 23, tier: 1 },
      ],
      note: "Valued from rare daggers with 155%+ Physical Damage, 23%+ attack speed and 320+ physical DPS (quality and a rune included).",
    },
    materials: [
      one(MATS.greaterEssenceHaste, "Crafted (23-25)% increased Attack Speed."),
      one(MATS.omenSinistralNecromancy),
      one(MATS.ancientJawbone, ONE_REVEAL),
      one(MATS.omenGreaterExaltation),
      one(MATS.greaterExalted, "Two modifiers under the omen."),
      { material: MATS.whetstone, qtyPerAttempt: 20, note: "20% quality, worst-case count." },
      one(MATS.artificers, "A one-handed weapon takes one socket."),
      one(MATS.greaterIronRune),
    ],
    hitRate: 0.5,
    guide: GUIDES_12.dagger_phys_haste!,
    preview: PREVIEWS.dagger_phys_haste,
  },
  {
    key: "staff_spell_transcendent",
    domain: "weapon",
    label: "Staff · +4 spell, spell damage, cast speed",
    base: {
      label: "Magic staff · +4 Spell Skills",
      category: "weapon.staff",
      rarity: "magic",
      ilvlMin: 78, // +4 to Level of all Spell Skills is modifier level 78 (RePoE)
      stats: [{ text: "# to Level of all Spell Skills", min: 4 }],
      note: "MAGIC staff, ilvl 78+, without cast speed. The granted skill depends on the base type: check it on the listing.",
    },
    result: {
      label: "Rare staff · +4 spell, 67%+ more spell damage, 39%+ cast speed",
      category: "weapon.staff",
      rarity: "rare",
      ilvlMin: 78,
      stats: [
        { text: "#% more Spell Damage", min: 67, tier: 1 },
        { text: "#% increased Cast Speed", min: 39, tier: 1 },
        { text: "# to Level of all Spell Skills", min: 4, tier: 1 },
      ],
      note: "Valued from rare staves with +4 Spell Skills, 67%+ more Spell Damage and 39%+ cast speed.",
    },
    materials: [
      one(MATS.aug, "Only when the base has no suffix."),
      one(MATS.greaterEssenceSorcery, "Crafted (67-76)% more Spell Damage."),
      one(MATS.artificers),
      one(MATS.astridsCreativity, "Allows the second crafted modifier; it stays in the item."),
      one(MATS.omenDextralCrystallisation, "Keeps the alloy off the prefixes."),
      one(MATS.transcendentAlloy, "Crafted (39-47)% increased Cast Speed with extra Cold damage."),
      one(MATS.omenSinistralNecromancy),
      one(MATS.preservedJawbone, ONE_REVEAL),
      one(MATS.omenGreaterExaltation),
      one(MATS.greaterExalted, "Two suffixes under the omen."),
    ],
    hitRate: 0.8,
    guide: GUIDES_12.staff_spell_transcendent!,
    preview: PREVIEWS.staff_spell_transcendent,
  },
  {
    key: "sceptre_minion_allies_spirit",
    domain: "weapon",
    label: "Sceptre · +4 minion, ally damage, Spirit",
    base: {
      label: "Magic sceptre · +4 Minion Skills",
      category: "weapon.sceptre",
      rarity: "magic",
      ilvlMin: 78, // +4 to Level of all Minion Skills is modifier level 78 (RePoE)
      stats: [{ text: "# to Level of all Minion Skills", min: 4 }],
      note: "MAGIC sceptre, ilvl 78+. The granted skill depends on the base type: check it on the listing.",
    },
    result: {
      label: "Rare sceptre · +4 minion, 75%+ ally damage, 45%+ Spirit",
      category: "weapon.sceptre",
      rarity: "rare",
      ilvlMin: 78,
      stats: [
        { text: "Allies in your Presence deal #% increased Damage", min: 75, tier: 1 },
        { text: "#% increased Spirit", min: 45, tier: 1 },
        { text: "# to Level of all Minion Skills", min: 4, tier: 2 },
      ],
      note: "Valued from rare sceptres with +4 Minion Skills, 75%+ ally damage and 45%+ increased Spirit.",
    },
    materials: [
      one(MATS.greaterEssenceCommand, "Crafted: Allies in your Presence deal (75-89)% increased Damage."),
      one(MATS.omenAbyssalEchoes, "One reroll of the reveal."),
      one(MATS.omenSinistralNecromancy),
      one(MATS.ancientJawbone, ONE_REVEAL),
      one(MATS.omenGreaterExaltation),
      one(MATS.greaterExalted, "Two suffixes under the omen."),
    ],
    hitRate: 0.3,
    guide: GUIDES_12.sceptre_minion_allies_spirit!,
    preview: PREVIEWS.sceptre_minion_allies_spirit,
  },
];
