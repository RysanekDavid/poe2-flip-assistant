import type { MaterialKey } from "../../craftMaterials";
import { ARMOUR_CLASSES, JEWELLERY_CLASSES, WEAPON_CLASSES, type PlannerClass } from "../../../lib/tools/plannerClasses";

/**
 * The bone that desecrates each class (item texts, poe2db Abyss page): Jawbone "a Rare Weapon or
 * Quiver", Rib "a Rare Armour", Collarbone "a Rare Amulet, Ring or Belt", Cranium "a Rare Jewel". A
 * Focus is taken as Armour because the game files it there (Items/Armours/Focii); only a third-party
 * guide says a Rib works on one (craftsimulation.com, desecrate-and-reveal), no item text does. The UI shows a bone's art on desecrated-pool mods.
 */
const perClass = (classes: readonly PlannerClass[], key: MaterialKey): Array<[string, MaterialKey]> => classes.map((c) => [c, key]);

export const BONE: Readonly<Record<string, MaterialKey>> = Object.fromEntries([
  ...perClass(JEWELLERY_CLASSES, "preservedCollarbone"),
  ...perClass(["Jewels"], "preservedCranium"),
  ...perClass(WEAPON_CLASSES, "preservedJawbone"),
  ...perClass(ARMOUR_CLASSES, "preservedRib"),
]);
/** Ancient bones (modifier level 40+); jewels have none (no Ancient Cranium). */
export const ANCIENT_BONE: Readonly<Record<string, MaterialKey>> = Object.fromEntries([
  ...perClass(JEWELLERY_CLASSES, "ancientCollarbone"),
  ...perClass(WEAPON_CLASSES, "ancientJawbone"),
  ...perClass(ARMOUR_CLASSES, "ancientRib"),
]);
