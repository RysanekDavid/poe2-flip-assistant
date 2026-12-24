import { RECIPES } from "../craftRecipes";
import type { ResolvedPreview } from "../itemView";
import { loadCraftCatalog } from "../tools/craftmoves/catalog";
import { loadPreviewData } from "./previewData";
import { resolvePreview } from "./resolve";

/** Every recipe's item views, keyed by recipe. Server-side: it reads the craft catalog. */

let cached: Record<string, ResolvedPreview> | null = null;

/** Resolved once per process: it only reads committed game data. */
export function recipePreviews(): Record<string, ResolvedPreview> {
  cached ??= Object.fromEntries(
    RECIPES.map((r) => [r.key, resolvePreview(loadCraftCatalog(), loadPreviewData(), r.preview, r.key, !r.base.type)]),
  );
  return cached;
}
