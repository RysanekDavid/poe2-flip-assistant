import { desecrated, essence, hiddenP, hiddenS, junkP, junkS, mod, runeMod, target } from "./lines";
import type { PreviewStep, RecipePreview } from "./schema";

/** Armour, glove, boot, helmet and shield previews — see weaponPreviews.ts for the conventions. */

const SIX_HIDDEN = [hiddenP("h1"), hiddenP("h2"), hiddenP("h3"), hiddenS("h4"), hiddenS("h5"), hiddenS("h6")];
const HIDDEN_IDS = SIX_HIDDEN.map((l) => l.id);

/** The Omen of Putrefaction step: every existing mod goes, six unrevealed ones arrive, corrupted. */
const putrefy = (step: number, wiped: string[]): PreviewStep => ({ step, remove: wiped, add: SIX_HIDDEN, corrupt: true });

const FOUR_JUNK = [junkP("p1"), junkP("p2"), junkS("s1"), junkS("s2")];
const FOUR_JUNK_IDS = FOUR_JUNK.map((l) => l.id);

const bootsPutrefaction = (base: string, prefixes: [string, string], augment: string): RecipePreview => ({
  base,
  ilvl: 82,
  start: { rarity: "Rare", lines: FOUR_JUNK },
  steps: [
    { step: 1, quality: 20, sockets: 1 },
    putrefy(2, FOUR_JUNK_IDS),
    {
      step: 3,
      remove: HIDDEN_IDS,
      add: [
        desecrated("MovementVelocity6"),
        desecrated(prefixes[0]),
        desecrated(prefixes[1]),
        desecrated("FireResist7"),
        desecrated("ColdResist7"),
        desecrated("ChaosResist5"),
      ],
    },
    { step: 4, unchanged: "choosing what to keep while revealing", miss: { remove: ["MovementVelocity6"], add: [junkP()] } },
    { step: 5, unchanged: "an omen held in reserve for a junk option set" },
    { step: 6, augments: [augment] },
  ],
});

const armourPutrefaction: RecipePreview = {
  base: "Vile Robe",
  ilvl: 80,
  start: { rarity: "Rare", lines: [junkP("p1"), junkP("p2"), junkS("s1")] },
  steps: [
    { step: 1, quality: 20, sockets: 2 },
    putrefy(2, ["p1", "p2", "s1"]),
    {
      step: 3,
      remove: HIDDEN_IDS,
      add: [
        desecrated("LocalIncreasedEnergyShield11"),
        desecrated("LocalIncreasedEnergyShieldPercent8"),
        desecrated("LocalIncreasedEnergyShieldAndLife6"),
        desecrated("FireResist7"),
        desecrated("ColdResist7"),
        desecrated("ChaosResist5"),
      ],
      miss: { remove: HIDDEN_IDS, add: SIX_HIDDEN.map((l, i) => (i < 3 ? junkP(`j${i}`) : junkS(`j${i}`))) },
    },
    { step: 4, unchanged: "an omen held in reserve for a junk option set", noMiss: "a junk reveal ends the craft" },
    { step: 5, augments: ["iron-rune", "iron-rune"] },
  ],
};

const glovesProjectile: RecipePreview = {
  base: "Polished Bracers",
  ilvl: 80,
  start: { rarity: "Normal", lines: [] },
  steps: [
    { step: 1, sockets: 1, augments: ["kolrs-hunt"] },
    { step: 2, rarity: "Rare", add: [junkP("p1"), junkP("p2"), junkS("s1"), junkS("s2")] },
    { step: 3, remove: ["s2"], add: [runeMod("MarksmanInfluenceProjectileSkills2")] },
    { step: 4, fracture: "MarksmanInfluenceProjectileSkills2", miss: { fracture: "p1" } },
    { step: 5, remove: ["s1"], add: [target("IncreasedAttackSpeed4")] },
    { step: 6, add: [target("AddedLightningDamage9")] },
    {
      step: 7,
      add: [desecrated("AbyssModArmourJewelleryUlamanSuffixLightningChaosResistance")],
      miss: { add: [desecrated("AbyssModArmourJewelleryUlamanSuffixStrengthAndDexterity", { target: false })] },
    },
  ],
};

const helmetTiara: RecipePreview = {
  base: "Ancestral Tiara",
  ilvl: 80,
  start: { rarity: "Normal", lines: [] },
  steps: [
    { step: 1, rarity: "Magic", add: [target("LocalIncreasedEnergyShield8")], miss: { rarity: "Magic", add: [mod("LightningResist7")] } },
    { step: 2, afterMiss: true, add: [target("LocalIncreasedEnergyShield8")], miss: { add: [junkP("p-aug")] } },
    { step: 3, rarity: "Rare", add: [essence("LocalIncreasedEnergyShieldPercent5")] },
    { step: 4, add: [desecrated("LocalIncreasedEnergyShieldAndLife6")], miss: { add: [junkP()] } },
    { step: 5, afterMiss: true, remove: ["junk-p"], add: [desecrated("LocalIncreasedEnergyShieldAndLife6")], miss: {} },
    { step: 6, add: [target("FireResist7"), target("ColdResist7")] },
    { step: 7, optional: true, sockets: 1, quality: 23 },
  ],
};

const vileRobe = (startMod: string, reveal: string): RecipePreview => ({
  base: "Vile Robe",
  ilvl: 79,
  start: { rarity: "Magic", lines: [mod(startMod)] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("LocalIncreasedEnergyShieldPercent5")] },
    { step: 2, add: [target("FireResist7"), target("ColdResist7")] },
    { step: 3, add: [desecrated(reveal)], miss: { add: [junkP()] } },
    { step: 4, afterMiss: true, remove: ["junk-p"], add: [desecrated(reveal)], miss: {} },
    { step: 5, quality: 20, sockets: 2, augments: ["greater-iron-rune", "greater-iron-rune"] },
  ],
});

const glovesDecay: RecipePreview = {
  base: "Secured Wraps",
  ilvl: 80,
  start: { rarity: "Rare", quality: 20, lines: [junkP("p1"), junkP("p2"), junkP("p3"), junkS("s1"), junkS("s2"), junkS("s3")] },
  steps: [
    { step: 1, sockets: 1 },
    { step: 2, augments: ["katlas-gloom"] },
    putrefy(3, ["p1", "p2", "p3", "s1", "s2", "s3"]),
    {
      step: 4,
      remove: HIDDEN_IDS,
      add: [
        runeMod("DecayInfluenceAilmentMagnitude2"),
        runeMod("DecayInfluenceBleedMagnitude2"),
        runeMod("DecayInfluenceFasterDamagingAilments2"),
        runeMod("DecayInfluenceAilmentDuration2"),
        desecrated("FireResist7"),
        desecrated("LifeLeech5"),
      ],
      miss: { remove: HIDDEN_IDS, add: SIX_HIDDEN.map((l, i) => (i < 3 ? junkP(`j${i}`) : junkS(`j${i}`))) },
    },
  ],
};

const bootsEvasionRuin: RecipePreview = {
  base: "Drakeskin Boots",
  ilvl: 82,
  start: { rarity: "Magic", lines: [mod("MovementVelocity6"), mod("LightningResist7")] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("ChaosResist4")] },
    { step: 2, add: [hiddenP()] },
    { step: 3, add: [target("LocalIncreasedEvasionRatingPercent7"), target("Dexterity8")] },
    { step: 4, remove: ["hidden-p"], add: [desecrated("LocalIncreasedEvasionRating7_")], miss: { remove: ["hidden-p"], add: [junkP()] } },
    { step: 5, afterMiss: true, remove: ["junk-p"], add: [desecrated("LocalIncreasedEvasionRating7_")], miss: {} },
    { step: 6, quality: 20, sockets: 1, augments: ["greater-desert-rune"] },
  ],
};

const bodyEvasionEs: RecipePreview = {
  base: "Austere Garb",
  ilvl: 80,
  start: { rarity: "Magic", lines: [mod("LocalIncreasedEvasionAndEnergyShield7"), junkS()] },
  steps: [
    { step: 1, rarity: "Rare", add: [essence("IncreasedLife8")] },
    { step: 2, add: [desecrated("LocalIncreasedEvasionAndEnergyShieldAndLife5")] },
    { step: 3, add: [target("FireResist6"), target("ColdResist6")] },
    { step: 4, quality: 20, sockets: 2, augments: ["iron-rune", "iron-rune"] },
  ],
};

const FLAT_ARMOUR = "LocalIncreasedPhysicalDamageReductionRating10";

const shieldFracture: RecipePreview = {
  base: "Tawhoan Tower Shield",
  ilvl: 81,
  start: { rarity: "Normal", lines: [], sockets: 2 },
  steps: [
    { step: 1, quality: 25 },
    { step: 2, rarity: "Magic", add: [target(FLAT_ARMOUR)], miss: { rarity: "Magic", add: [junkP()] } },
    { step: 3, add: [junkS("s1")] },
    { step: 4, rarity: "Rare", add: [essence("LocalIncreasedPhysicalDamageReductionRatingPercent5")] },
    { step: 5, add: [junkS("s2")] },
    { step: 6, fracture: FLAT_ARMOUR, miss: { fracture: "s2" } },
    {
      step: 7,
      remove: ["LocalIncreasedPhysicalDamageReductionRatingPercent5", "s1", "s2"],
      add: [target("LocalIncreasedPhysicalDamageReductionRatingPercent8_")],
    },
    { step: 8, add: [desecrated("LocalArmourAndStunThreshold6")], miss: { add: [junkP()] } },
    { step: 9, augments: ["greater-iron-rune", "greater-iron-rune"] },
    { step: 10, add: [target("FireResist7"), target("ColdResist7"), target("LightningResist7")] },
    { step: 11, optional: true, sanctify: true },
  ],
};

const bootsEsSpirit: RecipePreview = {
  base: "Luxurious Slippers",
  ilvl: 82,
  start: { rarity: "Normal", lines: [], sockets: 2 },
  steps: [
    { step: 1, rarity: "Magic", add: [target("MovementVelocity6")] },
    { step: 2, add: [target("Intelligence8")] },
    { step: 3, unchanged: "a Divine Orb only rerolls values" },
    { step: 4, rarity: "Rare", add: [junkP()] },
    { step: 5, add: [junkS("s1")], fracture: "MovementVelocity6", miss: { add: [junkS("s1")], fracture: "s1" } },
    { step: 6, remove: ["junk-p"], add: [target("IncreasedMana9")] },
    { step: 7, add: [desecrated("LocalIncreasedEnergyShield7")], miss: { add: [desecrated("IncreasedLife9", { target: false })] } },
    { step: 8, augments: ["astrids-creativity"], add: [target("FireResist7")] },
    {
      step: 9,
      remove: ["s1", "FireResist7"],
      add: [essence("EssenceLocalRuneAndSoulCoreEffect1"), essence("AlloySpiritOnBoots1")],
    },
    { step: 10, quality: 20, augments: ["astrids-creativity", "perfect-iron-rune"] },
    { step: 11, optional: true, sanctify: true },
  ],
};

export const ARMOUR_PREVIEWS = {
  boots_putrefaction: bootsPutrefaction("Sekhema Sandals", ["LocalIncreasedEnergyShield7", "LocalIncreasedEnergyShieldPercent7_"], "iron-rune"),
  boots_putrefaction_ev: bootsPutrefaction("Drakeskin Boots", ["LocalIncreasedEvasionRating7_", "LocalIncreasedEvasionRatingPercent7"], "greater-desert-rune"),
  armour_putrefaction: armourPutrefaction,
  gloves_projectile_plus2: glovesProjectile,
  helmet_tiara_es: helmetTiara,
  armour_vile_robe_spirit: vileRobe("IncreasedSpirit6", "LocalIncreasedEnergyShield11"),
  armour_vile_robe_es: vileRobe("LocalIncreasedEnergyShield11", "IncreasedSpirit8"),
  gloves_putrefaction_decay: glovesDecay,
  boots_evasion_ms_ruin: bootsEvasionRuin,
  armour_evasion_es_body_essence: bodyEvasionEs,
  shield_armour_fracture: shieldFracture,
  boots_es_ms_spirit_fracture: bootsEsSpirit,
} as const satisfies Record<string, RecipePreview>;
