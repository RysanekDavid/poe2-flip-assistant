import type { PlannerClass } from "../../../lib/tools/plannerClasses";
import { rows, type ClassRow, type EssenceOutcomeRow } from "./essenceRows";

/**
 * Alloy writes on weapons, off-hands and armour (jewellery: alloyOutcomes.ts). Read 2026-12-28 (game
 * 1.0.1) from the Class/Modifier table on each alloy's poe2db page; the class sets were compared with
 * the Coach's own table (services/coach/src/items/alloy.py, read separately) and agree. No page splits
 * by handedness. Two-line mods keep the catalog's line order. Not here: the RePoE Alloy* mods no page
 * lists (accuracy + attack speed, the 31-40% Runic Ward tier, two sceptre hybrids).
 */

const MARTIAL = ["Bows", "Crossbows", "Quarterstaves", "Spears", "One Hand Maces", "Two Hand Maces", "One Hand Swords", "Two Hand Swords", "Daggers", "Talismans"] as const;
const WEAPONS = [...MARTIAL, "Wands", "Staves", "Sceptres"] as const;
const SHIELDS = ["Tower Shields", "Crest Shields", "Targes", "Bucklers"] as const;
const ARMOUR = ["Body Armours", "Helmets", "Gloves", "Boots", ...SHIELDS, "Foci"] as const;

const on = (classes: readonly PlannerClass[], modId: string, text: string): ClassRow[] => classes.map((c) => [c, modId, text]);
const alloy = (id: string, label: string, page: string, perClass: ClassRow[]): EssenceOutcomeRow[] => rows(id, label, "alloy", page, perClass);

export const GEAR_ALLOY_OUTCOMES: readonly EssenceOutcomeRow[] = [
  ...alloy("adaptive-alloy", "Adaptive Alloy", "Adaptive_Alloy", [
    ...on(["Staves"], "AlloyDamageAsExtraFireTwoHandWhileMissingRunicWard1", "Gain (42-52)% of Damage as Extra Fire Damage while you are missing Runic Ward"),
    ...on(["Wands"], "AlloyDamageAsExtraFireWhileMissingRunicWard1", "Gain (21-26)% of Damage as Extra Fire Damage while you are missing Runic Ward"),
    ...on(["Sceptres"], "AlloyPuppetMasterChance1", "(30-50)% Surpassing Chance to gain a Puppet Master stack whenever you use a Command Skill"),
    ...on(["Gloves"], "AlloyAttackSpeedIfMissingWardRecently1", "(10-15)% increased Attack Speed while missing Runic Ward"),
  ]),
  ...alloy("celestial-alloy", "Celestial Alloy", "Celestial_Alloy", [
    ...on(["Staves", "Wands"], "AlloySpellLevelManaHybrid1", "+(142-188) to maximum Mana\n+1 to Level of all Spell Skills"),
    ...on(MARTIAL, "AlloyAccuracyCritChanceHybrid1", "+(327-427) to Accuracy Rating\n(5-8)% increased Critical Hit Chance"),
  ]),
  ...alloy("cyclonic-alloy", "Cyclonic Alloy", "Cyclonic_Alloy", [
    ...on(["Body Armours"], "AlloyReducedSlowPotency1", "(30-15)% reduced Slowing Potency of Debuffs on You"),
    ...on(["Boots"], "AlloySkillEffectDuration1", "(15-19)% increased Skill Effect Duration"),
    ...on(["Gloves"], "AlloyDamagingAilmentDuration1", "(20-25)% increased Duration of Damaging Ailments on Enemies"),
    ...on(["Helmets"], "AlloyArchonDuration1", "(35-42)% increased Archon Buff duration"),
  ]),
  ...alloy("expansive-alloy", "Expansive Alloy", "Expansive_Alloy", [
    ...on(["Gloves"], "AlloyRemnantPickupRange1", "Remnants can be collected from (35-50)% further away"),
    ...on(["Body Armours"], "AlloyPresenceAreaOfEffect1", "(35-50)% increased Presence Area of Effect"),
    ...on(["Helmets"], "AlloyManaCostEfficiency1", "(18-29)% increased Mana Cost Efficiency"),
    ...on(["Boots"], "AlloyTemporaryMinionSkillLimit1", "Temporary Minion Skills have +(1-2) to Limit of Minions summoned"),
  ]),
  ...alloy("mystic-alloy", "Mystic Alloy", "Mystic_Alloy", [
    ...on(["Helmets"], "AlloySpellAreaOfEffect1", "Spell Skills have (10-15)% increased Area of Effect"),
    ...on(["Gloves"], "AlloyAttackAreaOfEffect1", "(10-15)% increased Area of Effect for Attacks"),
    ...on(["Boots"], "AlloySpiritOnBoots1", "+(10-15) to Spirit"),
    ...on(["Quivers"], "AlloyChanceToChain1", "Projectile Attacks have (25-35)% chance to Chain"),
    ...on(["Staves", "Wands", "Sceptres"], "AlloyMaximumElementalInfusions1", "+1 to maximum number of Elemental Infusions"),
  ]),
  ...alloy("prismatic-alloy", "Prismatic Alloy", "Prismatic_Alloy", [
    ...on(["Gloves"], "AlloyElementalPenetration1", "Damage Penetrates (9-15)% Elemental Resistances"),
    ...on(MARTIAL, "AlloyAilmentMagnitude1", "(20-30)% increased Magnitude of Ailments you inflict"),
    ...on(["Foci", "Staves", "Wands"], "AlloyExposureEffect1", "(40-50)% increased Exposure Effect"),
    ...on(["Sceptres"], "AlloyMinionDamagingAilmentMagnitude1", "Minions have (40-49)% increased Magnitude of Damaging Ailments"),
  ]),
  ...alloy("protective-alloy", "Protective Alloy", "Protective_Alloy", [
    ...on(WEAPONS, "AlloyMaximumRunicWardWeapon1", "+(51-74) to maximum Runic Ward"),
    ...on(SHIELDS, "AlloyRunicWardOnBlock1", "Recover (10-15) Runic Ward when you Block"),
  ]),
  ...alloy("sovereign-alloy", "Sovereign Alloy", "Sovereign_Alloy", [
    ...on(WEAPONS, "AlloyEffectOfSocketedAugments1", "(20-30)% increased effect of Socketed Augment Items"),
    ...on(ARMOUR, "AlloyLocalWardIncreasePercent1", "(24-30)% increased Runic Ward"),
  ]),
  ...alloy("swift-alloy", "Swift Alloy", "Swift_Alloy", [
    ...on(["Gloves"], "AlloyCastSpeedGloves1", "(9-12)% increased Cast Speed"),
    ...on([...SHIELDS, "Foci"], "AlloyTotemPlacementSpeed1", "(30-49)% increased Totem Placement speed"),
  ]),
  ...alloy("the-runebinders-alloy", "The Runebinder's Alloy", "The_Runebinders_Alloy", [
    ...on(["Staves"], "AlloyNaturesArchon1", "(25-50)% chance to gain Nature's Archon when your Plants Overgrow"),
    ...on(["Wands"], "AlloyElementalSkillLimit1", "+1 to Limit for Elemental Skills"),
    ...on(["Sceptres"], "AlloyPuppeteerStacks1", "+(3-4) maximum stacks of Puppet Master"),
    ...on(["Crossbows"], "AlloyBallistaLimit1", "+2 to Ballista Totem Limit"),
    ...on(["Bows"], "AlloyMarkEffect", "(40-50)% increased Effect of your Mark Skills"),
  ]),
  ...alloy("the-runefathers-alloy", "The Runefather's Alloy", "The_Runefathers_Alloy", [
    ...on(["One Hand Maces", "Two Hand Maces"], "AlloyRetainGlory1", "(60-75)% chance for Skills to retain 40% of Glory on use"),
    ...on(["Quarterstaves"], "AlloyBellLimit1", "Tempest Bells are destroyed after an additional (4-5) Hits"),
    ...on(["Spears"], "AlloyMeleeStrikeRange1", "+(8-10) to Weapon Range"),
    ...on(["Talismans"], "AlloyLightningDamageIgnites1", "Lightning Damage from Hits also Contributes to Flammability and Ignite Magnitudes"),
  ]),
  ...alloy("transcendent-alloy", "Transcendent Alloy", "Transcendent_Alloy", [
    ...on(["Staves"], "AlloyCastSpeedDamageAsExtraColdHybrid1", "(39-47)% increased Cast Speed\nGain (11-16)% of Elemental Damage as Extra Cold Damage"),
    ...on(["Foci", "Wands"], "AlloyCastSpeedDamageAsExtraColdHybridOneHand1", "(26-31)% increased Cast Speed\nGain (7-11)% of Elemental Damage as Extra Cold Damage"),
    ...on(MARTIAL, "AlloyAttributeIncreasedLocalPhysicalDamageHybrid1", "+(7-10) to all Attributes\n(15-20)% increased Physical Damage"),
  ]),
];
