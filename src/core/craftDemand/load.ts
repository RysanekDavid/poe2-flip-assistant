import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CraftRecipe, RecipeLegSpec } from "../craftRecipes";
import { craftDemandSchema, type CraftDemandFile, type RecipeDemand } from "./schema";

export const CRAFT_DEMAND_PATH = join(process.cwd(), "src", "data", "poe2", "builds", "craft-demand.json");

/** What the count depends on. Labels, notes and support modifiers may change without a recount. */
export function specDigest(spec: RecipeLegSpec): string {
  const { type, category, pdpsMin, esMin, evMin, arMin } = spec;
  const stats = spec.stats.filter((s) => s.tier !== 2).map((s) => [s.text, s.min ?? null]);
  const text = JSON.stringify([type ?? null, type ? null : (category ?? null), pdpsMin ?? 0, esMin ?? 0, evMin ?? 0, arMin ?? 0, stats]);
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

let cached: CraftDemandFile | null = null;

export function loadCraftDemand(): CraftDemandFile {
  cached ??= craftDemandSchema.parse(JSON.parse(readFileSync(CRAFT_DEMAND_PATH, "utf8")));
  return cached;
}

/** Null when the recipe's result changed since the count: an old share would describe another item. */
export function demandFor(recipe: Pick<CraftRecipe, "key" | "result">, file: CraftDemandFile = loadCraftDemand()): RecipeDemand | null {
  const entry = file.recipes[recipe.key];
  return entry && entry.spec === specDigest(recipe.result) ? entry : null;
}
