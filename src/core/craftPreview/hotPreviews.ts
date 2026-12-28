import { desecrated, essence, junkP, junkS, mod, target } from "./lines";
import type { PreviewStep, RecipePreview } from "./schema";

/** Previews of the hot-item recipes (craftRecipeData11/12.ts) — see weaponPreviews.ts for the conventions. */

const twoTargets = (step: number, ...ids: [string, string]): PreviewStep => ({ step, add: ids.map(target) });

const attackLevels = (base: string, pick: string, runnerUp: string, attackSpeed: string): RecipePreview => ({
  base,
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent7"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalAddedPhysicalDamageTwoHand7")] },
    { step: 2, sockets: 2, augments: ["astrids-creativity"] },
    { step: 3, remove: ["junk-s"], add: [essence("EssenceAttackSkillLevel2H1")] },
    { step: 4, add: [desecrated(pick)], miss: { add: [desecrated(runnerUp, { target: false })] } },
    twoTargets(5, attackSpeed, "LocalIncreasedCriticalStrikeChance5"),
    { step: 6, quality: 20, augments: ["astrids-creativity", "perfect-iron-rune"] },
  ],
});

const dagger: RecipePreview = {
  base: "Plate Piercer",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent7"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalIncreasedAttackSpeed7")] },
    { step: 2, add: [desecrated("LocalAddedPhysicalDamage8")], miss: { add: [junkP("p-miss")] } },
    { step: 3, add: [target("LocalIncreasedCriticalStrikeChance5"), junkP("p3")] },
    { step: 4, quality: 20, sockets: 2, augments: ["greater-iron-rune", "greater-iron-rune"] },
  ],
};

const staff: RecipePreview = {
  base: "Chiming Staff",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("GlobalSpellGemsLevelTwoHandWeaponPrefix4"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("MoreSpellDamageOnTwoHandWeapon6")] },
    { step: 2, sockets: 1, augments: ["astrids-creativity"] },
    { step: 3, remove: ["junk-s"], add: [essence("AlloyCastSpeedDamageAsExtraColdHybrid1")] },
    { step: 4, add: [desecrated("SpellDamageGainedAsFireTwoHand5")], miss: { add: [junkP("p-miss")] } },
    { step: 5, add: [target("SpellCriticalStrikeMultiplierTwoHand5"), junkS("s3")] },
  ],
};

const sceptre: RecipePreview = {
  base: "Rattling Sceptre",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("GlobalMinionSpellSkillGemLevelWeaponPrefix4")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("NearbyAlliesAllDamage6")] },
    { step: 2, add: [desecrated("LocalIncreasedSpiritPercent6")], miss: { add: [junkP("p-miss")] } },
    twoTargets(3, "NearbyAlliesIncreasedAttackSpeed4", "NearbyAlliesCriticalStrikeChance5"),
  ],
};

const gloves: RecipePreview = {
  base: "Massive Mitts",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("AddedPhysicalDamage8"), mod("GlobalMeleeSkillGemLevel2")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("IncreasedLife7")] },
    twoTargets(2, "FireResist6", "ColdResist6"),
    { step: 3, add: [desecrated("LocalIncreasedPhysicalDamageReductionRatingPercent6")], miss: { add: [junkP("p-miss")] } },
  ],
};

const amulet: RecipePreview = {
  base: "Solar Amulet",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("GlobalMeleeSkillGemLevel3")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("IncreasedLife7")] },
    twoTargets(2, "FireResist6", "ColdResist6"),
    { step: 3, add: [desecrated("MaximumLifeIncrease2")], miss: { add: [junkP("p-miss")] } },
  ],
};

const focus: RecipePreview = {
  base: "Tasalian Focus",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("GlobalSpellGemsLevelFociPrefix1"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [junkP("p2")] },
    { step: 2, remove: ["junk-s"], add: [essence("AlloyCastSpeedDamageAsExtraColdHybridOneHand1")] },
    { step: 3, add: [desecrated("LocalIncreasedEnergyShieldPercent6")], miss: { add: [junkP("p-miss")] } },
    { step: 4, add: [junkS("s2"), junkS("s3")] },
    { step: 5, quality: 20 },
  ],
};

const ring: RecipePreview = {
  base: "Pearl Ring",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("IncreasedMana11"), mod("CastSpeedJewellery4")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("ItemFoundRarityIncrease3")] },
    { step: 2, add: [desecrated("ItemFoundRarityIncreasePrefix3")], miss: { add: [junkP("p-miss")] } },
    { step: 3, add: [junkP("p3"), target("FireResist6")] },
  ],
};

const bodyArmour: RecipePreview = {
  base: "Warlord Cuirass",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("IncreasedLife11"), mod("ArmourAppliesToElementalDamage5")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalIncreasedPhysicalDamageReductionRatingPercent5")] },
    { step: 2, add: [desecrated("LocalIncreasedPhysicalDamageReductionRating9_")], miss: { add: [junkP("p-miss")] } },
    twoTargets(3, "FireResist6", "ColdResist6"),
    { step: 4, quality: 20, sockets: 2, augments: ["greater-iron-rune", "greater-iron-rune"] },
  ],
};

const boots: RecipePreview = {
  base: "Tasalian Greaves",
  ilvl: 82,
  start: { rarity: "Magic", lines: [mod("MovementVelocity6")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("IncreasedLife7")] },
    { step: 2, add: [desecrated("LocalIncreasedPhysicalDamageReductionRatingPercent6")], miss: { add: [junkP("p-miss")] } },
    twoTargets(3, "FireResist6", "ColdResist6"),
    { step: 4, quality: 20, sockets: 1, augments: ["greater-iron-rune"] },
  ],
};

export const HOT_PREVIEWS = {
  sword_2h_phys_attack_levels: attackLevels("Greatsword", "LocalIncreasedPhysicalDamagePercentAndAccuracyRating6", "LocalAddedFireDamageTwoHand8_", "LocalIncreasedAttackSpeed7"),
  crossbow_phys_attack_levels: attackLevels("Siege Crossbow", "LocalAddedFireDamageTwoHand8_", "LocalIncreasedPhysicalDamagePercentAndAccuracyRating6", "LocalIncreasedAttackSpeed5"),
  dagger_phys_haste: dagger,
  staff_spell_transcendent: staff,
  sceptre_minion_allies_spirit: sceptre,
  gloves_melee_plus2_life: gloves,
  amulet_melee_plus3_life: amulet,
  focus_spell_transcendent: focus,
  ring_mana_cast_speed: ring,
  armour_ar_life: bodyArmour,
  boots_ar_ms35: boots,
} as const satisfies Record<string, RecipePreview>;
