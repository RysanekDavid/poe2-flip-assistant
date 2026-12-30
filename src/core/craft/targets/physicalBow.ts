import type { WeaponBase } from "../pricing/weaponDps";
import type { CraftCatalog } from "../../tools/craftmoves/catalog";
import { PHYSICAL_PREFIXES } from "./physicalPrefixes";
import { defineTarget, type TargetSpec, type TargetSpecInput } from "../engine/target";

/**
 * The physical bow. Which mods are wanted comes from the physical DPS formula, from what strong
 * characters wear and from the training cases; every choice is listed in `evidence`.
 * No step sequence is stored here: the engine finds the route.
 */

export interface BowBase {
  id: string;
  name: string;
  stats: WeaponBase;
}

/** Base stats from the game data (RePoE properties). Both bases roll the same modifiers. */
export const BOW_BASES: readonly BowBase[] = [
  { id: "warmonger", name: "Warmonger Bow", stats: { physicalMin: 56, physicalMax: 84, attackTimeMs: 833 } },
  { id: "obliterator", name: "Obliterator Bow", stats: { physicalMin: 49, physicalMax: 91, attackTimeMs: 870 } },
];

/** One Greater Iron Rune, put into every socket the craft left free before the sale. A bow has two. */
export const BOW_RUNE = { physicalPct: 18, materials: [{ id: "greater-iron-rune", label: "Greater Iron Rune", qty: 1 }, { id: "artificers", label: "Artificer's Orb", qty: 1 }] } as const;

/** White bases by item level, with the search that priced each: 170%+ physical needs level 82. */
export const BOW_WHITES = [{ ilvl: 82, search: "white-82" }, { ilvl: 81, search: "white" }] as const;

/**
 * Key classes, the measured price step ("at least this % physical") a base of the class is bought at,
 * and the item level such a base has: the searches asked for 81+, and the cheap listings are 81.
 */
export const BOW_KEY_BANDS = [
  { classId: "pp1", step: 170, ilvl: 82, label: "170-179%" },
  { classId: "pp2", step: 155, ilvl: 81, label: "155-169%" },
  { classId: "pp3", step: 140, ilvl: 81, label: "135-154%" },
  { classId: "pp4", step: 120, ilvl: 81, label: "110-134%" },
] as const;

const KEYS = BOW_KEY_BANDS.map((b) => b.classId);
const SPEEDS = ["as", "aa"];

const CLASSES: TargetSpecInput["classes"] = [
  ...PHYSICAL_PREFIXES,
  // the best tier alone: every Greater orb rolls it, so a class with the 14-16% tier in it would undervalue what they make
  { id: "as", label: "Attack Speed, 17%+", role: "accepted", side: "suffix", families: ["LocalIncreasedAttackSpeed"], minLevel: 37 },
  { id: "aa", label: "Amanamu's Attack Speed, 12-18%", role: "accepted", side: "suffix", modIds: ["AbyssModBowSpearAmanamuSuffixCompanionAndLocalAttackSpeed"] },
];

/** A mod without physical damage that buyers pay for. */
export interface BowSideMod {
  id: string;
  label: string;
  /** Ending of the searches that measured it: "rare-550-<search>". */
  search: string;
  modIds: readonly string[];
  families: readonly string[];
  minLevel: number;
}

export const BOW_SIDE_MODS: readonly BowSideMod[] = [
  { id: "lv", search: "attack-levels", label: "+2 to Level of all Attack Skills", modIds: ["EssenceAttackSkillLevel1H1"], families: [], minLevel: 0 },
  { id: "pl", search: "projectile-levels", label: "+3 or better to Level of all Projectile Skills", modIds: [], families: ["GlobalIncreaseProjectileSkillGemLevelWeapon"], minLevel: 55 },
  { id: "cd", search: "crit-damage", label: "20%+ to Critical Damage Bonus", modIds: [], families: ["LocalCriticalStrikeMultiplier"], minLevel: 59 },
];

export const bowSideModIds = (cat: CraftCatalog, m: BowSideMod): ReadonlySet<string> =>
  new Set([...m.modIds, ...Object.entries(cat.mods).filter(([, x]) => m.families.includes(x.family) && !x.craftedOnly && x.level >= m.minLevel).map(([id]) => id)]);

/**
 * Side mods the plan can aim at and protect. Critical damage is not one by default: as a class of its
 * own it adds half as many items again. Its price still counts wherever an unwanted suffix may be one.
 */
const sideClasses = (critDamage: boolean): TargetSpecInput["classes"] =>
  BOW_SIDE_MODS.filter((m) => critDamage || m.id !== "cd").map(({ id, label, modIds, families, minLevel }) => ({ id, label, role: "accepted", side: "suffix", modIds: [...modIds], families: [...families], minLevel }));

const EVIDENCE = [
  "Value is physical DPS, as measured: % physical, hybrid, flat physical and attack speed are what moves it.",
  "% physical is the key mod: nothing adds as much damage, and crafts start from it. Magic bows are priced by the roll at the measured steps 120+, 140+, 155+ and 170+: what lies between two steps sells for the lower one, and a roll under 120% has no price.",
  "Flat physical, third tier or better: the usual second prefix, and what Greater Abrasion writes.",
  "Hybrid physical is the third prefix: it adds 45-79% physical, about a seventh of the finished bow's damage. Crafters also accept a flat element, which physical DPS does not count and nobody priced.",
  "Attack speed: usual on strong bows, mostly from bones. Both speed lines of the Amanamu suffix are ONE mod.",
  "Minimum useful result: key mod, flat physical and attack speed. The third prefix is the part crafters do without.",
  "+2 attack skill levels (always crafted), +3 projectile levels and 20%+ critical damage are worth what buyers were measured to pay on top. Extra arrows, critical hit chance and weaker rolls are not measured and count for nothing.",
];

const PLAIN_NOTES = [
  "A bow is worth what its physical damage per second is worth: % physical, flat physical, hybrid and attack speed.",
  "Everything is built around the % physical mod. A magic bow is priced by the step its roll reaches: 120%, 140%, 155% or 170%. Below 120% it counts as worth nothing.",
  "Keep going until the bow has % physical, flat physical and attack speed. The hybrid mod is a bonus.",
  "+2 to Level of all Attack Skills, +3 or better to Projectile Skills and 20%+ Critical Damage Bonus raise the price. Extra arrows, critical hit chance and weaker rolls count for nothing here, so such a bow may sell for more.",
];

export function physicalBow({ critDamage = false }: { critDamage?: boolean } = {}): TargetSpec {
  const useful = [{ anyOf: KEYS }, { anyOf: ["fp"] }, { anyOf: SPEEDS }];
  return defineTarget({
    id: "bow-physical",
    label: "Physical bow",
    itemClass: "Bows",
    base: "Warmonger Bow",
    ilvl: 82,
    whittleSplit: 1,
    classes: [...CLASSES, ...sideClasses(critDamage)],
    results: [
      { id: "full", label: "finished bow: % physical, flat, hybrid and attack speed", grade: 3, rarity: "R", full: true, needs: [...useful, { anyOf: ["hy"] }] },
      { id: "useful", label: "% physical, flat physical and attack speed", grade: 2, rarity: "R", acceptable: true, needs: useful },
      { id: "damage", label: "% physical and flat physical", grade: 1, rarity: "R", needs: useful.slice(0, 2) },
    ],
    leftOut: [{ itemId: "greater-essence-of-haste", why: "Greater Essence of Haste: it spends the crafted slot on what a bone gives for less." }],
    evidence: EVIDENCE,
    plainNotes: PLAIN_NOTES,
  });
}
