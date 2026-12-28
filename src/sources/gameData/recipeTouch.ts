import type { CraftRecipe } from "../../core/craftRecipes";
import type { DataChange, DataUpdate } from "../../lib/gameDataContract";
import type { StoredGameUpdate } from "../../db/gameDataQueries";
import { CRAFTED_GROUP } from "./slim";

/** Which curated recipes read something an update changed: same item class and same mod wording. */

/** trade2 category of a recipe leg → the item class heading the diff groups by. */
export const RECIPE_CATEGORY_CLASSES: Record<string, string> = {
  "accessory.amulet": "Amulets",
  "accessory.belt": "Belts",
  "accessory.ring": "Rings",
  "armour.boots": "Boots",
  "armour.chest": "Body Armours",
  "armour.gloves": "Gloves",
  "armour.helmet": "Helmets",
  "armour.quiver": "Quivers",
  "weapon.bow": "Bows",
  "weapon.spear": "Spears",
  "weapon.wand": "Wands",
  "weapon.warstaff": "Quarterstaves",
  "weapon.twosword": "Two Hand Swords",
  "weapon.crossbow": "Crossbows",
  "weapon.dagger": "Daggers",
  "weapon.staff": "Staves",
  "weapon.sceptre": "Sceptres",
  "armour.focus": "Foci",
};

/** "(23-28)% increased Fire Damage" and "#% increased Fire Damage" reduce to the same key. */
export const statKey = (text: string): string =>
  text
    .toLowerCase()
    .replace(/\s*\(local\)/g, "") // trade2 marks local stats; the modifier text does not
    .replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?|#/g, "#")
    .replace(/\+/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** A trade2 pseudo total is moved by every modifier that adds to it. */
const PSEUDO_PARTS: ReadonlyMap<string, readonly string[]> = new Map([
  [
    statKey("+#% total Elemental Resistance"),
    ["Fire Resistance", "Cold Resistance", "Lightning Resistance", "all Elemental Resistances"].map((r) => statKey(`+#% to ${r}`)),
  ],
]);

export type ClassOfBase = (baseName: string) => string | null;

interface RecipeUse {
  label: string;
  /** "<class>|<stat key>" for every mod the recipe searches, plus base and material names. */
  stats: Set<string>;
  /** Stat keys alone: essence and alloy modifiers are recorded without an item class. */
  keys: Set<string>;
  names: Set<string>;
}

function useOf(recipe: CraftRecipe, classOfBase: ClassOfBase): RecipeUse {
  const stats = new Set<string>();
  const keys = new Set<string>();
  const names = new Set(recipe.materials.map((m) => m.material.label));
  for (const leg of [recipe.base, recipe.result]) {
    if (leg.type) names.add(leg.type);
    const itemClass = (leg.category && RECIPE_CATEGORY_CLASSES[leg.category]) || (leg.type ? classOfBase(leg.type) : null);
    for (const stat of leg.stats) {
      const key = statKey(stat.text);
      for (const part of [key, ...(PSEUDO_PARTS.get(key) ?? [])]) {
        keys.add(part);
        if (itemClass) stats.add(`${itemClass}|${part}`);
      }
    }
  }
  return { label: recipe.label, stats, keys, names };
}

function touches(use: RecipeUse, itemClass: string, change: DataChange): boolean {
  if (change.kind === "base_added" || change.kind === "base_removed") return use.names.has(change.name);
  if (change.kind === "base_changed") {
    // a renamed base is still spelled the old way in the recipe that needs editing
    const former = change.lines.find((line) => line.stat === "Name")?.from;
    return use.names.has(change.name) || (former != null && use.names.has(former));
  }
  return change.text.split("\n").some((line) =>
    itemClass === CRAFTED_GROUP ? use.keys.has(statKey(line)) : use.stats.has(`${itemClass}|${statKey(line)}`));
}

export function withRecipes(
  update: StoredGameUpdate,
  recipes: readonly CraftRecipe[],
  classOfBase: ClassOfBase,
): DataUpdate {
  const uses = recipes.map((r) => useOf(r, classOfBase));
  const { diff, ...head } = update;
  return {
    ...head,
    groups: diff.groups.map((group) => ({
      itemClass: group.itemClass,
      changes: group.changes.map((change) => ({
        change,
        recipes: uses.filter((use) => touches(use, group.itemClass, change)).map((use) => use.label),
      })),
    })),
  };
}
