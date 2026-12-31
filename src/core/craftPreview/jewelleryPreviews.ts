import { desecrated, essence, fractured, fracturedJunkP, hiddenP, junkP, junkS, mod, target } from "./lines";
import type { RecipePreview } from "./schema";

/** Ring, amulet and belt previews — see weaponPreviews.ts for the conventions. */

const ringCatalysing: RecipePreview = {
  base: "Ruby Ring",
  ilvl: 75,
  start: { rarity: "Magic", lines: [mod("AddedFireDamage9")] },
  steps: [
    { step: 1, add: [target("LightningResist7")] },
    { step: 2, rarity: "Rare", add: [essence("ItemFoundRarityIncrease3")] },
    { step: 3, quality: 20, catalyst: "tuls-catalyst" },
    { step: 4, quality: 0, add: [target("AddedColdDamage9"), junkS()], miss: { quality: 0, add: [target("IncreasedMana12"), junkS()] } },
    { step: 5, add: [hiddenP()] },
    { step: 6, remove: ["hidden-p"], add: [desecrated("IncreasedLife8")], miss: { remove: ["hidden-p"], add: [junkP()] } },
    { step: 7, quality: 20, catalyst: "tuls-catalyst" },
  ],
};

const amuletFracture: RecipePreview = {
  base: "Stellar Amulet",
  ilvl: 75,
  start: { rarity: "Magic", lines: [mod("GlobalSpellGemsLevel3")] },
  steps: [
    { step: 1, add: [target("MaximumManaIncrease3")] },
    { step: 2, rarity: "Rare", add: [essence("ItemFoundRarityIncrease3")] },
    { step: 3, add: [target("IncreasedLife7")] },
    { step: 5, fracture: "GlobalSpellGemsLevel3", miss: { fracture: "IncreasedLife7" } },
    { step: 6, add: [target("IncreasedSpirit5"), target("FireResist7")] },
    { step: 7, quality: 20, catalyst: "xophs-catalyst" },
  ],
};

const amuletSpiritLoop: RecipePreview = {
  base: "Stellar Amulet",
  ilvl: 80,
  start: { rarity: "Rare", lines: [mod("GlobalProjectileSkillGemLevel3")] },
  steps: [
    { step: 1, add: [target("FireResist7"), target("ColdResist7")] },
    { step: 2, add: [junkP("p1"), junkP("p2"), target("IncreasedMana12")] },
    { step: 3, remove: ["p1", "p2"], add: [fracturedJunkP("f1"), fracturedJunkP("f2")] },
    {
      step: 4,
      remove: ["IncreasedMana12"],
      add: [desecrated("IncreasedSpirit5")],
      miss: { remove: ["IncreasedMana12"], add: [desecrated("IncreasedLife7", { target: false })] },
    },
    { step: 5, quality: 20, catalyst: "adaptive-catalyst" },
  ],
};

const amuletBeginner: RecipePreview = {
  base: "Stellar Amulet",
  ilvl: 75,
  start: { rarity: "Magic", lines: [junkS("s1")] },
  steps: [
    { step: 1, rarity: "Rare", add: [junkP("p1"), essence("ItemFoundRarityIncrease3")] },
    { step: 2, add: [desecrated("AbyssModAmuletAmanamuPrefixGlobalDefences")], noMiss: "a filler prefix is kept — the guide names no other outcome" },
    { step: 3, add: [junkP("p2"), junkS("s2")] },
  ],
};

const ringBreachMana: RecipePreview = {
  base: "Breach Ring",
  ilvl: 75,
  start: { rarity: "Rare", lines: [fractured("ItemFoundRarityIncrease3"), junkP("p1"), junkP("p2"), junkS("s1")] },
  steps: [
    { step: 1, remove: ["p1", "p2", "s1"], add: [target("IncreasedMana12")] },
    { step: 2, add: [essence("EssenceIncreasedManaPercent1")] },
    { step: 3, add: [desecrated("AbyssModRingAmuletAmanamuPrefixMinionDamageIfYou'veHitRecently")], miss: { add: [junkP()] } },
    { step: 4, afterMiss: true, remove: ["junk-p"], add: [desecrated("AbyssModRingAmuletAmanamuPrefixMinionDamageIfYou'veHitRecently")], miss: {} },
    { step: 5, quality: 0, add: [target("ColdResist7"), target("LightningResist7")], miss: { quality: 0, add: [target("ColdResist7"), junkS()] } },
    { step: 6, afterMiss: true, remove: ["junk-s"], add: [target("LightningResist7")] },
  ],
};

const amuletSpiritChaos: RecipePreview = {
  base: "Solar Amulet",
  ilvl: 80,
  start: { rarity: "Rare", lines: [fractured("GlobalProjectileSkillGemLevel3"), junkP("p1"), junkS("s1")] },
  steps: [
    { step: 1, remove: ["p1", "s1"], add: [target("IncreasedSpirit5")] },
    { step: 2, add: [essence("EssenceGlobalDefences1")] },
    { step: 3, quality: 20, catalyst: "xophs-catalyst", add: [target("FireResist7"), target("ColdResist7")] },
    {
      step: 4,
      add: [desecrated("IncreasedLife9")],
      miss: { add: [desecrated("AbyssModAmuletKurgalPrefixEnergyShieldFromEquippedBody", { target: false })] },
    },
  ],
};

const amuletBreachQuality: RecipePreview = {
  base: "Gold Amulet",
  ilvl: 75,
  start: { rarity: "Rare", lines: [mod("GlobalSpellGemsLevel3"), junkP("p1")] },
  steps: [
    { step: 1, add: [essence("EssenceBreach")], fracture: "EssenceBreach" },
    { step: 2, quality: 34, catalyst: "sibilant-catalyst" },
    { step: 3, add: [desecrated("FireResist7"), target("ColdResist7"), target("IncreasedSpirit5")] },
  ],
};

const beltLifeRes: RecipePreview = {
  base: "Heavy Belt",
  ilvl: 65,
  start: { rarity: "Magic", lines: [mod("IncreasedLife7"), mod("FireResist6")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("ColdResist6")] },
    {
      step: 2,
      add: [desecrated("AbyssModArmourJewelleryUlamanSuffixLightningChaosResistance")],
      miss: { add: [junkS()] },
    },
    { step: 3, add: [target("IncreasedPhysicalDamageReductionRating8_")] },
  ],
};

const ringPrismatic: RecipePreview = {
  base: "Prismatic Ring",
  ilvl: 75,
  start: { rarity: "Magic", lines: [mod("IncreasedLife6"), mod("FireResist6")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("ColdResist6")] },
    {
      step: 2,
      add: [desecrated("AbyssModArmourJewelleryUlamanSuffixLightningChaosResistance")],
      miss: { add: [junkS()] },
    },
    { step: 3, quality: 0, add: [target("AddedPhysicalDamage9")] },
    { step: 4, quality: 20, catalyst: "xophs-catalyst", add: [target("AddedFireDamage9")] },
  ],
};

const ringGoldRarity: RecipePreview = {
  base: "Gold Ring",
  ilvl: 75,
  start: { rarity: "Magic", lines: [mod("ItemFoundRarityIncreasePrefix3"), mod("FireResist6")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("ItemFoundRarityIncrease3")] },
    { step: 2, add: [desecrated("AllResistances4")], noMiss: "the guide keeps the best offered resistance" },
    { step: 3, quality: 0, add: [target("AddedColdDamage9"), junkP()] },
    { step: 4, optional: true, remove: ["FireResist6"], add: [target("ColdResist6")] },
  ],
};

export const JEWELLERY_PREVIEWS = {
  ring_catalysing_exalt: ringCatalysing,
  amulet_fracture_plus3: amuletFracture,
  amulet_plus3_spirit_loop: amuletSpiritLoop,
  amulet_desecrated_beginner: amuletBeginner,
  ring_breach_mana_stacker: ringBreachMana,
  amulet_plus3_spirit_chaos: amuletSpiritChaos,
  amulet_plus4_breach_quality: amuletBreachQuality,
  belt_life_res_desecrated_hybrid: beltLifeRes,
  ring_prismatic_catalyst_attack: ringPrismatic,
  ring_gold_rarity_opulence: ringGoldRarity,
} as const satisfies Record<string, RecipePreview>;
