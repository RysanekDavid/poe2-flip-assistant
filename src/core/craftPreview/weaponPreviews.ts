import { desecrated, essence, hiddenP, hiddenS, junkP, junkS, mod, target } from "./lines";
import type { RecipePreview } from "./schema";

/**
 * Weapon and quiver previews. Every state follows the recipe's base leg, materials and guide
 * steps; where a step's outcome is random the line is the outcome you are fishing for (target).
 */

const bowAmanamu: RecipePreview = {
  base: "Warmonger Bow",
  ilvl: 77,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent6")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalIncreasedCriticalStrikeChance4")] },
    { step: 2, add: [hiddenS()], noMiss: "the bone only adds an unrevealed line — a miss shows at the reveal" },
    {
      step: 3,
      remove: ["hidden-s"],
      add: [desecrated("AbyssModBowSpearAmanamuSuffixCompanionAndLocalAttackSpeed")],
      miss: { remove: ["hidden-s"], add: [desecrated("AbyssModBowSpearAmanamuSuffixChancePierceAdditionalTime", { target: false })] },
    },
    { step: 4, add: [target("LocalAddedPhysicalDamage9"), target("LocalAddedColdDamage9")] },
    { step: 5, sockets: 2, augments: ["greater-iron-rune", "greater-iron-rune"] },
  ],
};

const wandAlloy: RecipePreview = {
  base: "Dueling Wand",
  ilvl: 80,
  start: { rarity: "Rare", lines: [mod("SpellCriticalStrikeChance4"), junkP("p1"), junkP("p2")] },
  steps: [
    { step: 1, sockets: 1, augments: ["astrids-creativity"] },
    { step: 2, remove: ["p1"], add: [essence("AlloyCastSpeedDamageAsExtraColdHybridOneHand1")] },
    { step: 3, remove: ["p2"], add: [desecrated("IncreasedMana11")] },
    {
      step: 4,
      add: [target("MoreSpellDamageOnWeapon8"), junkP("p3")],
      noMiss: "the guide recovers with an Annulment and slams again — what a miss rolls is random",
    },
  ],
};

const quarterstaffCrit: RecipePreview = {
  base: "Razor Quarterstaff",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent6"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalAddedPhysicalDamageTwoHand7")] },
    {
      step: 2,
      add: [desecrated("LocalCriticalMultiplier5")],
      miss: { add: [desecrated("AbyssModQuarterstaffAmanamuPrefixFireDamageIgniteMagnitude", { target: false })] },
    },
    { step: 3, add: [target("LocalIncreasedCriticalStrikeChance5")], sockets: 1, augments: ["greater-iron-rune"] },
  ],
};

const quiverPutrefaction: RecipePreview = {
  base: "Primed Quiver",
  ilvl: 81,
  start: { rarity: "Rare", lines: [junkP("p1"), junkP("p2"), junkP("p3"), junkS("s1"), junkS("s2"), junkS("s3")] },
  steps: [
    {
      step: 1,
      remove: ["p1", "p2", "p3", "s1", "s2", "s3"],
      add: [hiddenP("h1"), hiddenP("h2"), hiddenP("h3"), hiddenS("h4"), hiddenS("h5"), hiddenS("h6")],
      corrupt: true,
    },
    {
      step: 2,
      remove: ["h1", "h2", "h3", "h4", "h5", "h6"],
      add: [
        desecrated("DamageWithBows6"),
        desecrated("AddedPhysicalDamage9"),
        desecrated("AbyssModQuiverUlamanPrefixIncreasesToProjectileSpeedApplyToDamage"),
        desecrated("AdditionalArrowChanceQuiver2"),
        desecrated("AttackCriticalStrikeMultiplier6"),
        desecrated("IncreasedAttackSpeed4"),
      ],
    },
    { step: 3, unchanged: "rerolls the reveal options only when the reveal missed", miss: { remove: ["DamageWithBows6"], add: [junkP()] } },
  ],
};

const crossbowBallista: RecipePreview = {
  base: "Siege Crossbow",
  ilvl: 79,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent6"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalAddedPhysicalDamageTwoHand7")] },
    { step: 2, add: [hiddenP()] },
    { step: 3, add: [target("LocalCriticalMultiplier6"), target("LocalIncreasedAttackSpeed5")] },
    {
      step: 4,
      remove: ["hidden-p"],
      add: [desecrated("AbyssModCrossbowUlamanPrefixMaximumRangedAttackTotems")],
      miss: { remove: ["hidden-p"], add: [desecrated("AbyssModGenWeaponUlamanPrefixLightningPenetration", { target: false })] },
    },
    { step: 5, quality: 20, sockets: 2, augments: ["greater-iron-rune", "greater-iron-rune"] },
  ],
};

const bowAbrasion: RecipePreview = {
  base: "Warmonger Bow",
  ilvl: 77,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent5"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalAddedPhysicalDamage7")] },
    { step: 2, add: [desecrated("LocalAddedColdDamage9")] },
    { step: 3, unchanged: "rerolls the reveal options only when the reveal missed", miss: { remove: ["LocalAddedColdDamage9"], add: [junkP()] } },
    { step: 4, add: [target("LocalIncreasedAttackSpeed5"), target("LocalIncreasedCriticalStrikeChance6")] },
  ],
};

const bowSeeking: RecipePreview = {
  base: "Warmonger Bow",
  ilvl: 77,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent5"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalIncreasedCriticalStrikeChance4")] },
    { step: 2, add: [desecrated("LocalAddedPhysicalDamage9")] },
    { step: 3, unchanged: "rerolls the reveal options only when the reveal missed", miss: { remove: ["LocalAddedPhysicalDamage9"], add: [junkP()] } },
    { step: 4, add: [target("LocalAddedColdDamage9"), target("LocalIncreasedAttackSpeed5")] },
  ],
};

const quarterstaffFlames: RecipePreview = {
  base: "Razor Quarterstaff",
  ilvl: 77,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent5"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalAddedFireDamageTwoHand7")] },
    {
      step: 2,
      add: [desecrated("AbyssModQuarterstaffAmanamuPrefixFireDamageIgniteMagnitude")],
      miss: { add: [junkP()] },
    },
    { step: 3, quality: 20, sockets: 2, augments: ["greater-iron-rune", "greater-iron-rune"] },
  ],
};

const spearBleed: RecipePreview = {
  base: "Grand Spear",
  ilvl: 79,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent7"), mod("GlobalMeleeSkillGemLevelWeapon4")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalAddedPhysicalDamage7")] },
    { step: 2, add: [hiddenP()] },
    {
      step: 3,
      remove: ["hidden-p"],
      add: [desecrated("LocalIncreasedPhysicalDamagePercentAndAccuracyRating7")],
      miss: { remove: ["hidden-p"], add: [junkP()] },
    },
    {
      step: 4,
      add: [target("LocalIncreasedAttackSpeed8"), target("LocalIncreasedCriticalStrikeChance6")],
      miss: { add: [junkS("s1"), junkS("s2")] },
    },
    { step: 5, quality: 20, sockets: 1, augments: ["farruls-rune-of-the-hunt"] },
    { step: 6, quality: 25 },
  ],
};

const wandCold: RecipePreview = {
  base: "Dueling Wand",
  ilvl: 65,
  start: { rarity: "Magic", lines: [mod("GlobalColdSpellGemsLevelWeaponPrefix3"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("MoreSpellDamageOnWeapon6")] },
    {
      step: 2,
      add: [desecrated("AbyssModWandAmanamuPrefixIncreasedElementalDamage")],
      miss: { add: [junkP()] },
    },
    { step: 3, add: [target("IncreasedCastSpeed5"), target("SpellCriticalStrikeChance5")] },
  ],
};

const wandLottery: RecipePreview = {
  base: "Dueling Wand",
  ilvl: 80,
  start: { rarity: "Normal", lines: [], sockets: 2 },
  steps: [
    { step: 1, quality: 20 },
    {
      step: 2,
      rarity: "Magic",
      add: [target("MoreSpellDamageOnWeapon8"), target("SpellCriticalStrikeChance6_")],
      miss: { rarity: "Magic", add: [junkP(), junkS()] },
    },
    { step: 3, afterMiss: true, quality: 30 },
  ],
};

const bowDeadeye: RecipePreview = {
  base: "Warmonger Bow",
  ilvl: 81,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedPhysicalDamagePercent7")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalAddedPhysicalDamage7")] },
    { step: 2, add: [target("LocalIncreasedCriticalStrikeChance5"), junkS()] },
    { step: 3, optional: true, add: [junkP("p3")] },
    { step: 4, sockets: 2, augments: ["astrids-creativity"] },
    { step: 5, remove: ["junk-s"], add: [essence("EssenceAttackSkillLevel1H1")] },
    {
      step: 6,
      add: [desecrated("AbyssModBowSpearAmanamuSuffixCompanionAndLocalAttackSpeed")],
      miss: { add: [desecrated("AbyssModBowSpearAmanamuSuffixChancePierceAdditionalTime", { target: false })] },
    },
    { step: 7, augments: ["astrids-creativity", "perfect-iron-rune"] },
    { step: 8, optional: true, unchanged: "the Forgemark only changes the item at the reforge, and into a random modifier" },
  ],
};

export const WEAPON_PREVIEWS = {
  bow_phys_abrasion_amanamu: bowDeadeye,
  bow_amanamu: bowAmanamu,
  wand_alloy_crystallisation: wandAlloy,
  quarterstaff_desecrate_crit: quarterstaffCrit,
  quiver_putrefaction: quiverPutrefaction,
  crossbow_sovereign_ballista: crossbowBallista,
  bow_abrasion_desecrated_prefix: bowAbrasion,
  bow_seeking_desecrated_prefix: bowSeeking,
  quarterstaff_flames_desecrated_prefix: quarterstaffFlames,
  spear_bleed_abrasion_necro: spearBleed,
  wand_cold_skills_sorcery_desecrate: wandCold,
  wand_ilvl80_perfect_orb_lottery: wandLottery,
} as const satisfies Record<string, RecipePreview>;
