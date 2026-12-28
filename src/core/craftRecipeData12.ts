import { GUIDES_13 } from "./craftGuideData13";
import { MATS } from "./craftMaterials";
import { ALL_PREVIEWS as PREVIEWS } from "./craftPreview/allPreviews";
import type { CraftRecipe, RecipeMaterialLine } from "./craftRecipes";

/**
 * Twelfth batch: armour and jewellery many characters wear and no recipe covered (game data 1.0.1).
 * qtyPerAttempt is one pass per BOUGHT BASE: resets and rerolls are neither billed nor counted in
 * the hit rate. 0.8 = every searched modifier is certain, shaded for the unsearched random ones.
 * Provenance: craftProvenanceData5.ts.
 */

const one = (material: RecipeMaterialLine["material"], note?: string): RecipeMaterialLine => ({ material, qtyPerAttempt: 1, ...(note ? { note } : {}) });

const ONE_REVEAL = "One reveal; resets are not counted here or in the hit rate.";
const TWO_SUFFIXES: RecipeMaterialLine[] = [
  one(MATS.omenGreaterExaltation),
  one(MATS.omenDextralExaltation),
  one(MATS.greaterExalted, "Two suffixes under the two omens."),
];

export const RECIPES_12: CraftRecipe[] = [
  {
    key: "gloves_melee_plus2_life",
    domain: "armour",
    label: "Gloves · +2 Melee Skills, Life, flat phys",
    base: {
      label: "Magic gloves · +2 Melee + flat Physical",
      category: "armour.gloves",
      rarity: "magic",
      ilvlMin: 65, // flat Physical (10-15) to (18-26) is modifier level 65 (RePoE)
      stats: [
        { text: "# to Level of all Melee Skills", min: 2 },
        { text: "Adds # to # Physical Damage to Attacks", min: 14 },
      ],
      note: "MAGIC gloves with exactly these two modifiers. The minimum is the average of the flat Physical roll.",
    },
    result: {
      label: "Rare gloves · +2 Melee, 100+ Life, flat Physical",
      category: "armour.gloves",
      rarity: "rare",
      ilvlMin: 65,
      stats: [
        { text: "# to Level of all Melee Skills", min: 2, tier: 1 },
        { text: "# to maximum Life", min: 100, tier: 1 },
        { text: "Adds # to # Physical Damage to Attacks", min: 14, tier: 2 },
      ],
      note: "Valued from rare gloves with +2 Melee Skills, 100+ Life and flat Physical. Resistances are not searched, so comparables with good ones can pull the price up.",
    },
    materials: [
      one(MATS.greaterEssenceTheBody, "Crafted +(100-119) to maximum Life."),
      ...TWO_SUFFIXES,
      one(MATS.omenSinistralNecromancy),
      one(MATS.preservedRib, ONE_REVEAL),
    ],
    hitRate: 0.8,
    guide: GUIDES_13.gloves_melee_plus2_life!,
    preview: PREVIEWS.gloves_melee_plus2_life,
  },
  {
    key: "amulet_melee_plus3_life",
    domain: "jewellery",
    label: "Amulet · +3 Melee Skills, Life",
    base: {
      label: "Magic amulet · +3 Melee Skills",
      category: "accessory.amulet",
      rarity: "magic",
      ilvlMin: 75, // +3 to Level of all Melee Skills is modifier level 75 (RePoE)
      stats: [{ text: "# to Level of all Melee Skills", min: 3 }],
      note: "MAGIC amulet without Life. Skip the base types with fewer than 3 + 3 slots.",
    },
    result: {
      label: "Rare amulet · +3 Melee, 100+ Life",
      category: "accessory.amulet",
      rarity: "rare",
      ilvlMin: 75,
      stats: [
        { text: "# to Level of all Melee Skills", min: 3, tier: 1 },
        { text: "# to maximum Life", min: 100, tier: 1 },
      ],
      note: "Valued from rare amulets with +3 Melee Skills and 100+ Life. Spirit is not searched: an amulet with it is worth more.",
    },
    materials: [
      one(MATS.greaterEssenceTheBody, "Crafted +(100-119) to maximum Life."),
      ...TWO_SUFFIXES,
      one(MATS.omenSinistralNecromancy),
      one(MATS.preservedCollarbone, "One reveal; Spirit is a bonus, not part of the hit rate."),
    ],
    hitRate: 0.8,
    guide: GUIDES_13.amulet_melee_plus3_life!,
    preview: PREVIEWS.amulet_melee_plus3_life,
  },
  {
    key: "focus_spell_transcendent",
    domain: "armour",
    label: "Focus · +1 spell, cast speed, ES",
    base: {
      label: "Magic ES focus · +1 Spell Skills",
      category: "armour.focus",
      rarity: "magic",
      ilvlMin: 75,
      esMin: 80,
      stats: [{ text: "# to Level of all Spell Skills", min: 1 }],
      note: "MAGIC Tasalian or Sacred Focus without cast speed.",
    },
    result: {
      label: "Rare focus · +1 spell, 26%+ cast speed, 150+ ES",
      category: "armour.focus",
      rarity: "rare",
      ilvlMin: 75,
      esMin: 150,
      stats: [
        { text: "# to Level of all Spell Skills", min: 1, tier: 1 },
        { text: "#% increased Cast Speed", min: 26, tier: 1 },
      ],
      note: "Valued from rare foci with +1 Spell Skills, 26%+ cast speed and 150+ Energy Shield.",
    },
    materials: [
      one(MATS.aug, "Only when the base has no suffix."),
      one(MATS.greaterRegal),
      one(MATS.omenDextralCrystallisation, "Keeps the alloy off +1 Spell Skills."),
      one(MATS.transcendentAlloy, "Crafted (26-31)% increased Cast Speed with extra Cold damage."),
      one(MATS.omenSinistralNecromancy),
      one(MATS.preservedRib, ONE_REVEAL),
      one(MATS.omenGreaterExaltation),
      one(MATS.greaterExalted, "Two modifiers under the omen."),
      { material: MATS.scrap, qtyPerAttempt: 20, note: "20% quality, worst-case count." },
    ],
    hitRate: 0.4,
    guide: GUIDES_13.focus_spell_transcendent!,
    preview: PREVIEWS.focus_spell_transcendent,
  },
  {
    key: "ring_mana_cast_speed",
    domain: "jewellery",
    label: "Ring · Mana, cast speed, rarity",
    base: {
      label: "Magic ring · 150+ Mana + 17%+ cast speed",
      category: "accessory.ring",
      rarity: "magic",
      ilvlMin: 70, // +(150-164) to maximum Mana is modifier level 70 (RePoE)
      stats: [
        { text: "# to maximum Mana", min: 150 },
        { text: "#% increased Cast Speed", min: 17 },
      ],
      note: "MAGIC ring with exactly these two modifiers. Skip Dusk, Gloam, Penumbra and Tenebrous Rings.",
    },
    result: {
      label: "Rare ring · 150+ Mana, 17%+ cast speed, 15%+ rarity",
      category: "accessory.ring",
      rarity: "rare",
      ilvlMin: 70,
      stats: [
        { text: "# to maximum Mana", min: 150, tier: 1 },
        { text: "#% increased Cast Speed", min: 17, tier: 1 },
        { text: "#% increased Rarity of Items found", min: 15, tier: 2 },
      ],
      note: "Valued from rare rings with 150+ Mana, 17%+ cast speed and 15%+ rarity. Resistances are not searched, so comparables with good ones can pull the price up.",
    },
    materials: [
      one(MATS.greaterEssenceOpulence, "Crafted (15-18)% increased Rarity of Items found."),
      one(MATS.omenSinistralNecromancy),
      one(MATS.preservedCollarbone, ONE_REVEAL),
      one(MATS.omenGreaterExaltation),
      one(MATS.greaterExalted, "Fills the last prefix and the last suffix."),
    ],
    hitRate: 0.8,
    guide: GUIDES_13.ring_mana_cast_speed!,
    preview: PREVIEWS.ring_mana_cast_speed,
  },
  {
    key: "armour_ar_life",
    domain: "armour",
    label: "Body armour · Armour + Life",
    base: {
      label: "Magic Armour body · 180+ Life",
      category: "armour.chest",
      rarity: "magic",
      ilvlMin: 75,
      arMin: 490, // a pure Armour base of the top tier (Warlord Cuirass, Ornate Plate: 496)
      stats: [{ text: "# to maximum Life", min: 180 }],
      note: "MAGIC Warlord Cuirass, Abyssal Cuirass or Ornate Plate, without % Armour.",
    },
    result: {
      label: "Rare body armour · 1400+ Armour, 180+ Life",
      category: "armour.chest",
      rarity: "rare",
      ilvlMin: 75,
      arMin: 1400,
      stats: [{ text: "# to maximum Life", min: 180, tier: 1 }],
      note: "Valued from rare body armours with 1400+ Armour (quality and two runes included) and 180+ Life. Resistances are not searched, so comparables with good ones can pull the price up.",
    },
    materials: [
      one(MATS.greaterEssenceEnhancement, "Crafted (68-79)% increased Armour on this base."),
      one(MATS.omenSinistralNecromancy),
      one(MATS.ancientRib, ONE_REVEAL),
      ...TWO_SUFFIXES,
      { material: MATS.scrap, qtyPerAttempt: 20, note: "20% quality, worst-case count." },
      { material: MATS.artificers, qtyPerAttempt: 2, note: "Two sockets." },
      { material: MATS.greaterIronRune, qtyPerAttempt: 2 },
    ],
    hitRate: 0.5,
    guide: GUIDES_13.armour_ar_life!,
    preview: PREVIEWS.armour_ar_life,
  },
  {
    key: "boots_ar_ms35",
    domain: "armour",
    label: "Boots · 35% movement speed, Life, Armour",
    base: {
      label: "Magic Armour boots · 35% movement speed",
      category: "armour.boots",
      rarity: "magic",
      ilvlMin: 82, // 35% increased Movement Speed is modifier level 82 (RePoE)
      arMin: 250, // Tasalian 280, Vaal 268, Ornate Greaves 256
      stats: [{ text: "#% increased Movement Speed", min: 35 }],
      note: "MAGIC Tasalian, Vaal or Ornate Greaves without Life.",
    },
    result: {
      label: "Rare boots · 35% movement speed, 100+ Life, 500+ Armour",
      category: "armour.boots",
      rarity: "rare",
      ilvlMin: 82,
      arMin: 500,
      stats: [
        { text: "#% increased Movement Speed", min: 35, tier: 1 },
        { text: "# to maximum Life", min: 100, tier: 1 },
      ],
      note: "Valued from rare boots with 35% movement speed, 100+ Life and 500+ Armour (quality and a rune included). Resistances are not searched, so comparables with good ones can pull the price up.",
    },
    materials: [
      one(MATS.greaterEssenceTheBody, "Crafted +(100-119) to maximum Life."),
      one(MATS.omenSinistralNecromancy),
      one(MATS.ancientRib, ONE_REVEAL),
      ...TWO_SUFFIXES,
      { material: MATS.scrap, qtyPerAttempt: 20, note: "20% quality, worst-case count." },
      one(MATS.artificers),
      one(MATS.greaterIronRune),
    ],
    hitRate: 0.5,
    guide: GUIDES_13.boots_ar_ms35!,
    preview: PREVIEWS.boots_ar_ms35,
  },
];
