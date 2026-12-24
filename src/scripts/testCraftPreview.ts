/*
 * Every recipe's item preview, held against the craft catalog, the recipe's own legs and its guide
 * (craftPreviewRules.ts). Run: tsx src/scripts/testCraftPreview.ts
 */
import { RECIPES } from "../core/craftRecipes";
import { loadPreviewData } from "../core/craftPreview/previewData";
import { resolvePreview } from "../core/craftPreview/resolve";
import { loadCraftCatalog } from "../core/tools/craftmoves/catalog";
import { buildPreviewData } from "./buildPreviewData";
import { recipeProblems } from "./craftPreviewCheck";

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

console.log(failures === 0 ? "\nALL PASSED" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
