/*
 * Every recipe's item preview, held against the craft catalog, the recipe's own legs and its guide
 * (craftPreviewRules.ts). Run: tsx src/scripts/testCraftPreview.ts
 */
import { RECIPES } from "../core/craftRecipes";
import { loadPreviewData } from "../core/craftPreview/previewData";
import { resolvePreview } from "../core/craftPreview/resolve";
import { fractured } from "../core/craftPreview/lines";
import { startState } from "../core/craftPreview/state";
import { MATS, type CraftMaterial } from "../core/craftMaterials";
import { loadCraftCatalog } from "../core/tools/craftmoves/catalog";
import { buildPreviewData } from "./buildPreviewData";
import { recipeProblems } from "./craftPreviewCheck";
import { stepProblems } from "./craftPreviewRules";

let failures = 0;
function ok(name: string, cond: boolean, extra = ""): void {
  console.log(`  ${cond ? "PASS" : "FAIL"} ${name}${cond || !extra ? "" : `  (${extra})`}`);
  if (!cond) failures++;
}

const cat = loadCraftCatalog();
const data = loadPreviewData();

console.log("Recipe item previews");
ok("preview-data.json matches the snapshot (npm run build:preview-data)", JSON.stringify(buildPreviewData()) === JSON.stringify(data));
ok("every recipe has a preview", RECIPES.length > 0 && RECIPES.every((r) => r.preview !== undefined));
for (const recipe of RECIPES) {
  let problems: string[];
  try {
    resolvePreview(cat, data, recipe.preview, recipe.key, !recipe.base.type);
    problems = recipeProblems(cat, data, recipe);
  } catch (e) {
    problems = [e instanceof Error ? e.message : String(e)];
  }
  ok(recipe.key, problems.length === 0, problems.join("; "));
}

// --- a fractured line can only come from a currency that creates one ---
{
  const state = startState(RECIPES[0]!.preview);
  const fracturedBy = (mat: CraftMaterial): string[] =>
    stepProblems({ do: "fixture", mats: [mat] }, { step: 1, add: [fractured("LocalIncreasedPhysicalDamagePercent7")] }, state, state);
  const rejected = (mat: CraftMaterial): boolean => fracturedBy(mat).some((p) => p.startsWith("adds a fractured modifier"));
  ok("Exalted Orb cannot add a fractured modifier", rejected(MATS.exalted));
  ok("Fracturing Orb locks, it cannot add one", rejected(MATS.fracturing));
  ok("Auric Gold and Sanguine Iron can", !rejected(MATS.auricGold) && !rejected(MATS.sanguineIron));
}

console.log(failures === 0 ? "\nALL PASSED" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
