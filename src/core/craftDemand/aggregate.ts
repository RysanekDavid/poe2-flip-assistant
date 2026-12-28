import type { CraftRecipe, RecipeLegSpec } from "../craftRecipes";
import { MIN_GROUP, type CraftDemandFile, type RecipeDemand } from "./schema";
import { wearsResult, type WornItem } from "./wornItem";

/** Characters in, anonymous shares out (pure). */

export interface WornCharacter {
  ascendancy: string;
  items: WornItem[];
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Weight of one sampled character: the sample is not proportional to how many play each ascendancy. */
export type Weight = (c: WornCharacter) => number;

function shareOf(characters: readonly WornCharacter[], total: number, weight: Weight): { n: number; share: number } {
  return { n: characters.length, share: round2((100 * characters.reduce((s, c) => s + weight(c), 0)) / total) };
}

export interface DemandInput {
  meta: Omit<CraftDemandFile["meta"], "sample">;
  characters: readonly WornCharacter[];
  /** Players per ascendancy in the whole ladder. */
  population: ReadonlyMap<string, number>;
  recipes: ReadonlyArray<Pick<CraftRecipe, "key" | "result">>;
  digest: (spec: RecipeLegSpec) => string;
}

export function aggregateDemand({ meta, characters, population, recipes, digest }: DemandInput): CraftDemandFile {
  const groups = new Map<string, WornCharacter[]>();
  for (const c of characters) groups.set(c.ascendancy, [...(groups.get(c.ascendancy) ?? []), c]);
  for (const name of groups.keys()) if (!population.has(name)) throw new Error(`no ladder population for ascendancy "${name}"`);
  const weight: Weight = (c) => (population.get(c.ascendancy) ?? 0) / (groups.get(c.ascendancy)?.length ?? 1);
  const total = characters.reduce((s, c) => s + weight(c), 0);
  const shown = [...groups].filter(([, cs]) => cs.length >= MIN_GROUP).sort((a, b) => (a[0] < b[0] ? -1 : 1));

  const recipeDemand = ({ result }: Pick<CraftRecipe, "result">): RecipeDemand => {
    const wearers = characters.filter((c) => c.items.some((i) => wearsResult(result, i)));
    const byAscendancy = shown.map(([name, cs]) => [name, shareOf(wearers.filter((c) => c.ascendancy === name), cs.length, () => 1)] as const);
    return { spec: digest(result), ...shareOf(wearers, total, weight), byAscendancy: Object.fromEntries(byAscendancy) };
  };
  return {
    version: 1,
    meta: { ...meta, sample: characters.length },
    ascendancies: shown.map(([name, cs]) => ({ name, sample: cs.length, population: population.get(name) ?? 0 })),
    recipes: Object.fromEntries(recipes.map((r) => [r.key, recipeDemand(r)])),
  };
}
