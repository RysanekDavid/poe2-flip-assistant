import type { PlannerClass } from "../../../lib/tools/plannerClasses";
import { rows, type ClassRow, type EssenceOutcomeRow } from "./essenceRows";

/**
 * Essence writes on weapons, off-hands and armour. Read 2026-12-24 (game 1.0.1) from poe2db's Essence
 * overview, which words the classes as groups ("One Handed Melee Weapon or Bow"); the groups below are
 * spelled out on the pages of Haste, Battle, Seeking, Abrasion, Flames, Ruin, Insulation, Enhancement
 * and the Body. Every row's text matches one catalog mod, checked on every base of the class
 * (testEssenceTable). Bows take the one-handed values and Crossbows the two-handed ones.
 *
 * Not here: Greater Infinite (a random attribute),
 * the corrupted essences other than Horror stay out for the reasons given in essenceOutcomes.ts. Alloys are
 * in alloyOutcomesGear.ts.
 */

const ONE_HANDED = ["One Hand Swords", "One Hand Maces", "Spears", "Daggers", "Bows"] as const;
const TWO_HANDED = ["Two Hand Swords", "Two Hand Maces", "Quarterstaves", "Crossbows", "Talismans"] as const;
const RANGED = ["Bows", "Crossbows"] as const;
const MARTIAL = [...ONE_HANDED, ...TWO_HANDED] as const;
const MELEE = MARTIAL.filter((c) => !(RANGED as readonly string[]).includes(c));
const SHIELDS = ["Tower Shields", "Crest Shields", "Targes", "Bucklers"] as const;
const WORN = ["Body Armours", "Helmets", "Gloves", "Boots"] as const;
const ARMOUR = [...WORN, ...SHIELDS, "Foci"] as const;

const on = (classes: readonly PlannerClass[], modId: string, text: string): ClassRow[] => classes.map((c) => [c, modId, text]);

/** A flat weapon damage essence: one roll on one-handed weapons and bows, a bigger one on two-handed ones. */
const flat = (element: "Physical" | "Fire" | "Cold" | "Lightning", oneHand: string, twoHand: string): ClassRow[] => [
  ...on(ONE_HANDED, `LocalAdded${element}Damage7`, `Adds ${oneHand} ${element} Damage`),
  ...on(TWO_HANDED, `LocalAdded${element}DamageTwoHand7`, `Adds ${twoHand} ${element} Damage`),
];
const extra = (element: "Physical" | "Fire" | "Cold" | "Lightning"): ClassRow[] => [
  ...on(ONE_HANDED, `EssenceDamageasExtra${element}1`, `Gain (15-20)% of Damage as Extra ${element} Damage`),
  ...on(TWO_HANDED, `EssenceDamageasExtra${element}2H`, `Gain (25-33)% of Damage as Extra ${element} Damage`),
];

const greater = (name: string, perClass: ClassRow[]): EssenceOutcomeRow[] => rows(`greater-essence-of-${name.toLowerCase().replace(/ /g, "-")}`, `Greater Essence of ${name}`, "greater", `Greater_Essence_of_${name.replace(/ /g, "_")}`, perClass);
const perfect = (name: string, perClass: ClassRow[]): EssenceOutcomeRow[] => rows(`perfect-essence-of-${name.toLowerCase().replace(/ /g, "-")}`, `Perfect Essence of ${name}`, "perfect", `Perfect_Essence_of_${name.replace(/ /g, "_")}`, perClass);

/**
 * Enhancement raises the base's own defences. The page prints one line for every class, "(68-79)%
 * increased Armour, Evasion and Energy Shield"; the split per defence type is inferred from the mods
 * each base can roll in the game data, no page states it.
 */
const DEFENCES: ClassRow[] = [
  ...on([...WORN, "Tower Shields"], "LocalIncreasedPhysicalDamageReductionRatingPercent5", "(68-79)% increased Armour"),
  ...on([...WORN, "Bucklers"], "LocalIncreasedEvasionRatingPercent5", "(68-79)% increased Evasion Rating"),
  ...on([...WORN, "Foci"], "LocalIncreasedEnergyShieldPercent5", "(68-79)% increased Energy Shield"),
  ...on([...WORN, "Targes"], "LocalIncreasedArmourAndEvasion5", "(68-79)% increased Armour and Evasion"),
  ...on([...WORN, "Crest Shields"], "LocalIncreasedArmourAndEnergyShield5", "(68-79)% increased Armour and Energy Shield"),
  ...on(WORN, "LocalIncreasedEvasionAndEnergyShield5_", "(68-79)% increased Evasion and Energy Shield"),
  ...on(WORN, "LocalIncreasedArmourAndEvasionAndEnergyShield5", "(68-79)% increased Armour, Evasion and Energy Shield"),
];

const GREATER_ROWS: readonly EssenceOutcomeRow[] = [
  ...greater("Abrasion", flat("Physical", "(16-24) to (28-42)", "(21-32) to (36-54)")),
  ...greater("Flames", flat("Fire", "(35-44) to (56-71)", "(51-64) to (77-98)")),
  ...greater("Ice", flat("Cold", "(31-38) to (47-59)", "(42-53) to (64-81)")),
  ...greater("Electricity", flat("Lightning", "(1-6) to (85-107)", "(1-8) to (117-149)")),
  ...greater("Haste", [...on(MELEE, "LocalIncreasedAttackSpeed7", "(23-25)% increased Attack Speed"), ...on(RANGED, "LocalIncreasedAttackSpeed4", "(14-16)% increased Attack Speed")]),
  ...greater("Battle", [...on(MARTIAL, "LocalIncreasedAccuracy7", "+(237-346) to Accuracy Rating"), ...on(["Gloves", "Quivers"], "IncreasedAccuracy7", "+(237-346) to Accuracy Rating")]),
  ...greater("Seeking", [
    ...on(MARTIAL, "LocalIncreasedCriticalStrikeChance4", "(37-46)% increased Critical Hit Chance"),
    ...on(["Foci", "Wands"], "SpellCriticalStrikeChance4", "(47-53)% increased Critical Hit Chance for Spells"),
    ...on(["Staves"], "SpellCriticalStrikeChanceTwoHand4", "(70-79)% increased Critical Hit Chance for Spells"),
  ]),
  ...greater("Sorcery", [
    ...on(["Wands"], "MoreSpellDamageOnWeapon6", "(42-46)% more Spell Damage"),
    ...on(["Foci"], "MoreSpellDamageOnFocus4", "(18-19)% more Spell Damage"),
    ...on(["Staves"], "MoreSpellDamageOnTwoHandWeapon6", "(67-76)% more Spell Damage"),
  ]),
  ...greater("Alacrity", [...on(["Foci", "Wands"], "IncreasedCastSpeed5", "(22-24)% increased Cast Speed"), ...on(["Staves"], "IncreasedCastSpeedTwoHand5", "(34-37)% increased Cast Speed")]),
  ...greater("Command", on(["Sceptres"], "NearbyAlliesAllDamage6", "Allies in your Presence deal (75-89)% increased Damage")),
  ...greater("Enhancement", DEFENCES),
  ...greater("the Body", [...on(["Body Armours", "Helmets", ...SHIELDS], "IncreasedLife8", "+(120-139) to maximum Life"), ...on(["Boots", "Gloves"], "IncreasedLife7", "+(100-119) to maximum Life")]),
  ...greater("the Mind", on(["Boots", "Gloves", "Helmets"], "IncreasedMana7", "+(80-89) to maximum Mana")),
  ...greater("Insulation", on(ARMOUR, "FireResist6", "+(31-35)% to Fire Resistance")),
  ...greater("Thawing", on(ARMOUR, "ColdResist6", "+(31-35)% to Cold Resistance")),
  ...greater("Grounding", on(ARMOUR, "LightningResist6", "+(31-35)% to Lightning Resistance")),
  ...greater("Ruin", on(ARMOUR, "ChaosResist4", "+(16-19)% to Chaos Resistance")),
  ...greater("Opulence", on(["Boots", "Gloves", "Helmets"], "ItemFoundRarityIncrease3", "(15-18)% increased Rarity of Items found")),
];

const PERFECT_ROWS: readonly EssenceOutcomeRow[] = [
  ...perfect("Abrasion", extra("Physical")),
  ...perfect("Flames", extra("Fire")),
  ...perfect("Ice", extra("Cold")),
  ...perfect("Electricity", extra("Lightning")),
  ...perfect("Haste", on(MARTIAL, "EssenceOnslaughtonKill1", "(20-25)% chance to gain Onslaught on Killing Hits with this Weapon")),
  ...perfect("Battle", [...on(ONE_HANDED, "EssenceAttackSkillLevel1H1", "+2 to Level of all Attack Skills"), ...on(TWO_HANDED, "EssenceAttackSkillLevel2H1", "+3 to Level of all Attack Skills")]),
  ...perfect("Sorcery", [...on(["Wands"], "EssenceSpellSkillLevel1HPrefix1", "+2 to Level of all Spell Skills"), ...on(["Staves"], "EssenceSpellSkillLevel2HPrefix1", "+3 to Level of all Spell Skills")]),
  ...perfect("Alacrity", [...on(["Foci", "Wands"], "EssenceManaCostReduction", "(18-20)% increased Mana Cost Efficiency"), ...on(["Staves"], "EssenceManaCostReduction2H", "(28-32)% increased Mana Cost Efficiency")]),
  ...perfect("Command", on(["Sceptres"], "EssenceAuraEffect1", "Aura Skills have (15-20)% increased Magnitudes")),
  ...perfect("the Body", on(["Body Armours"], "EssenceIncreasedLifePercent1", "(8-10)% increased maximum Life")),
  ...perfect("Ruin", on(["Body Armours"], "EssencePhysicalDamageTakenAsChaos1", "(10-15)% of Physical Damage from Hits taken as Chaos Damage")),
  ...perfect("Seeking", on(["Body Armours"], "EssenceReducedCriticalDamageAgainstYou1", "Hits against you have (40-50)% reduced Critical Damage Bonus")),
  ...perfect("Thawing", on(["Helmets"], "EssenceColdRecoupLife1", "(26-30)% of Cold Damage taken Recouped as Life")),
  ...perfect("Grounding", on(["Gloves"], "EssenceLightningRecoupLife1", "(26-30)% of Lightning Damage taken Recouped as Life")),
  ...perfect("Opulence", on(["Gloves"], "EssenceGoldDropped1", "(10-15)% increased Quantity of Gold Dropped by Slain Enemies")),
];

/** The one corrupted essence a gear plan uses: no Vaal involved, it writes on a rare like a Perfect one. */
const HORROR_ROWS: readonly EssenceOutcomeRow[] = rows("essence-of-horror", "Essence of Horror", "corrupted", "Essence", on(["Gloves", "Boots"], "EssenceLocalRuneAndSoulCoreEffect1", "60% increased effect of Socketed Augment Items"));

export const GEAR_ESSENCE_OUTCOMES: readonly EssenceOutcomeRow[] = [...GREATER_ROWS, ...PERFECT_ROWS, ...HORROR_ROWS];
