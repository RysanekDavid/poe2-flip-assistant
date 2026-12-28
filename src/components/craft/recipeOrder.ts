import type { CraftDomain } from "../../core/craftRecipes";
import type { RecipeView } from "./craftView";

/** The order and sections of the recipe list: hot items first, then by item type. */

export const DOMAIN_ORDER: readonly CraftDomain[] = ["weapon", "armour", "jewellery", "jewel"];

export const DOMAIN_TITLE: Record<CraftDomain, string> = {
  weapon: "Weapon",
  armour: "Armour",
  jewellery: "Jewellery",
  jewel: "Jewel",
};

export interface RecipeSection<R> {
  id: "hot" | CraftDomain;
  title: string;
  recipes: R[];
}

type Orderable = Pick<RecipeView, "domain" | "label" | "hotFor">;

const byType = (a: Orderable, b: Orderable): number =>
  DOMAIN_ORDER.indexOf(a.domain) - DOMAIN_ORDER.indexOf(b.domain) || a.label.localeCompare(b.label);

/** A hot recipe is listed once, under "Hot"; empty sections are left out. */
export function recipeSections<R extends Orderable>(recipes: readonly R[]): RecipeSection<R>[] {
  const sorted = [...recipes].sort(byType);
  const sections: RecipeSection<R>[] = [
    { id: "hot", title: "Hot", recipes: sorted.filter((r) => r.hotFor.length > 0) },
    ...DOMAIN_ORDER.map((domain) => ({
      id: domain,
      title: DOMAIN_TITLE[domain],
      recipes: sorted.filter((r) => r.hotFor.length === 0 && r.domain === domain),
    })),
  ];
  return sections.filter((s) => s.recipes.length > 0);
}
