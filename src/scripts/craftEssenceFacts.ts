/*
 * What every essence and alloy a recipe uses writes, per craft-catalog item class. RePoE ships no
 * essence table, so these rows are read from the material's poe2db page (2026-12-19, game 1.0.0).
 * testCraftNumbers.ts holds the recipes' quoted values and result thresholds against them.
 */

const MARTIAL_1H = ["One Hand Swords", "One Hand Axes", "One Hand Maces", "Spears", "Daggers", "Bows", "Flails"];
const MARTIAL_2H = ["Two Hand Swords", "Two Hand Axes", "Two Hand Maces", "Quarterstaves", "Crossbows", "Talismans"];
const MARTIAL = [...MARTIAL_1H, ...MARTIAL_2H];
const SHIELDS = ["Tower Shields", "Bucklers", "Targes", "Crest Shields"];
const ARMOUR = ["Helmets", "Body Armours", "Gloves", "Boots", ...SHIELDS, "Foci"];
const RES_CLASSES = [...ARMOUR, "Rings", "Amulets", "Belts"];

type Facts = Record<string, Record<string, readonly string[]>>;

const each = (classes: readonly string[], ...texts: string[]): Record<string, readonly string[]> =>
  Object.fromEntries(classes.map((c) => [c, texts]));

export const ESSENCE_FACTS: Facts = {
  "greater-essence-of-seeking": {
    ...each(MARTIAL, "(37-46)% increased Critical Hit Chance"),
    ...each(["Wands", "Foci"], "(47-53)% increased Critical Hit Chance for Spells"),
    ...each(["Staves"], "(70-79)% increased Critical Hit Chance for Spells"),
  },
  "greater-essence-of-opulence": each(["Helmets", "Rings", "Amulets", "Boots", "Gloves"], "(15-18)% increased Rarity of Items found"),
  "greater-essence-of-flames": {
    ...each(MARTIAL_1H, "Adds (35-44) to (56-71) Fire Damage"),
    ...each(MARTIAL_2H, "Adds (51-64) to (77-98) Fire Damage"),
  },
  "greater-essence-of-abrasion": {
    ...each(MARTIAL_1H, "Adds (16-24) to (28-42) Physical Damage"),
    ...each(MARTIAL_2H, "Adds (21-32) to (36-54) Physical Damage"),
  },
  "essence-of-hysteria": {
    ...each(["Gloves"], "(25-29)% increased Critical Damage Bonus"),
    ...each(["Boots"], "30% increased Movement Speed"),
  },
  "greater-essence-of-enhancement": each(ARMOUR, "(68-79)% increased Armour, Evasion and Energy Shield"),
  "perfect-essence-of-enhancement": each(["Amulets"], "(20-30)% increased Global Armour, Evasion and Energy Shield"),
  "greater-essence-of-ruin": each(RES_CLASSES, "+(16-19)% to Chaos Resistance"),
  "greater-essence-of-thawing": each(RES_CLASSES, "+(31-35)% to Cold Resistance"),
  "greater-essence-of-insulation": each(RES_CLASSES, "+(31-35)% to Fire Resistance"),
  "greater-essence-of-sorcery": {
    ...each(["Wands"], "(42-46)% more Spell Damage"),
    ...each(["Foci"], "(18-19)% more Spell Damage"),
    ...each(["Staves"], "(67-76)% more Spell Damage"),
  },
  "greater-essence-of-command": each(["Sceptres"], "Allies in your Presence deal (75-89)% increased Damage"),
  "greater-essence-of-haste": {
    ...each(MARTIAL.filter((c) => c !== "Bows" && c !== "Crossbows"), "(23-25)% increased Attack Speed"),
    ...each(["Bows", "Crossbows"], "(14-16)% increased Attack Speed"),
  },
  "essence-of-horror": each(["Gloves", "Boots"], "60% increased effect of Socketed Augment Items"),
  "perfect-essence-of-the-mind": each(["Rings"], "(4-6)% increased maximum Mana"),
  "greater-essence-of-the-body": {
    ...each(["Amulets", "Boots", "Gloves"], "+(100-119) to maximum Life"),
    ...each(["Belts", "Body Armours", "Helmets", ...SHIELDS], "+(120-139) to maximum Life"),
  },
  "essence-of-the-breach": each(["Rings", "Amulets"], "+20% to Maximum Quality"),
  // the Abyss essence writes a mark for the next desecration, not a value
  "essence-of-the-abyss": each([...MARTIAL, "Wands", "Staves", "Rings", "Amulets", "Belts"], "Mark of the Abyssal Lord"),
  "transcendent-alloy": {
    ...each(["Wands", "Foci"], "(26-31)% increased Cast Speed", "Gain (7-11)% of Elemental Damage as Extra Cold Damage"),
    ...each(["Staves"], "(39-47)% increased Cast Speed", "Gain (11-16)% of Elemental Damage as Extra Cold Damage"),
    ...each(MARTIAL, "(15-20)% increased Physical Damage", "+(7-10) to all Attributes"),
  },
  "mystic-alloy": each(["Boots"], "+(10-15) to Spirit"),
  "runic-alloy": each(["Amulets"], "(6-10)% increased maximum Runic Ward"),
  "perfect-essence-of-battle": {
    ...each(MARTIAL_1H, "+2 to Level of all Attack Skills"),
    ...each(MARTIAL_2H, "+3 to Level of all Attack Skills"),
  },
  "concentrated-liquid-fear": each(["Jewels"], "(12-18)% increased Critical Damage Bonus"),
};
