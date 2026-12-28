import { z } from "zod/v3";

/**
 * The item classes the craft planner plans, in the game's own class names (RePoE, trade2, poe2db).
 * Its own file so both halves of the planner contract can read it. Axes, Flails and Claws are left
 * out: the game data has bases for them, but the 1.0.0 notes add only Swords, Daggers and Traps, and
 * no source shows the others dropping. Traps are missing from the committed RePoE snapshot.
 */
export const JEWELLERY_CLASSES = ["Rings", "Amulets", "Belts"] as const;
export const WEAPON_CLASSES = [
  "Bows",
  "Crossbows",
  "Quarterstaves",
  "Spears",
  "One Hand Maces",
  "Two Hand Maces",
  "One Hand Swords",
  "Two Hand Swords",
  "Daggers",
  "Talismans",
  "Wands",
  "Staves",
  "Sceptres",
  "Quivers",
] as const;
export const ARMOUR_CLASSES = ["Body Armours", "Helmets", "Gloves", "Boots", "Tower Shields", "Crest Shields", "Targes", "Bucklers", "Foci"] as const;

export const PLANNER_CLASSES = [...JEWELLERY_CLASSES, "Jewels", ...WEAPON_CLASSES, ...ARMOUR_CLASSES] as const;
export type PlannerClass = (typeof PLANNER_CLASSES)[number];
export const plannerClassSchema = z.enum(PLANNER_CLASSES);

const ARMOUR: ReadonlySet<string> = new Set(ARMOUR_CLASSES);
export const isArmourClass = (itemClass: string): boolean => ARMOUR.has(itemClass);

const NO_ARTIFICER: ReadonlySet<string> = new Set(["Quivers", "Sceptres"]);
/** Classes an Artificer's Orb adds a socket to: "a Martial Weapon, wand, staff or Armour" (item text, 1.0.1; it names no sceptre). */
export const takesSocket = (itemClass: string): boolean =>
  ARMOUR.has(itemClass) || ((WEAPON_CLASSES as readonly string[]).includes(itemClass) && !NO_ARTIFICER.has(itemClass));
