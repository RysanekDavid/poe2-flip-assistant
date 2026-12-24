/*
 * Every recipe's item preview, held against the craft catalog, the recipe's own legs and its guide
 * (craftPreviewRules.ts). Run: tsx src/scripts/testCraftPreview.ts
 */
import { RECIPES, type CraftRecipe } from "../core/craftRecipes";
import { flattenGuide } from "../core/craftRetry";
import { loadPreviewData } from "../core/craftPreview/previewData";
import { resolvePreview } from "../core/craftPreview/resolve";
import { recipePreviewSchema, type PreviewStep } from "../core/craftPreview/schema";
import { stateChain } from "../core/craftPreview/state";
import { loadCraftCatalog } from "../core/tools/craftmoves/catalog";
import { buildPreviewData } from "./buildPreviewData";
import { baseProblems, legProblems, limitProblems, sourceProblems, stepProblems, type RuleCtx } from "./craftPreviewRules";

let failures = 0;
function ok(name: string, cond: boolean, extra = ""): void {
  console.log(`  ${cond ? "PASS" : "FAIL"} ${name}${cond || !extra ? "" : `  (${extra})`}`);
  if (!cond) failures++;
}

const cat = loadCraftCatalog();
const data = loadPreviewData();

function recipeProblems(recipe: CraftRecipe): string[] {
  const preview = recipePreviewSchema.parse(recipe.preview);
  const base = cat.bases[preview.base];
  if (!base) return [`base ${preview.base} is not in the craft catalog`];
  const ctx: RuleCtx = { cat, data, recipe, itemClass: base.itemClass };
  const guide = flattenGuide(recipe.guide);
  const chain = stateChain(preview, recipe.key);
  const out = [...baseProblems(ctx, preview, chain.start), ...sourceProblems(ctx, preview, preview.start.lines, null, chain.start), ...limitProblems(ctx, chain.start)];
  let last = 0;
  preview.steps.forEach((delta: PreviewStep, i) => {
    const { before, after, miss } = chain.steps[i]!;
    const step = guide[delta.step - 1]?.step;
    const at = (problems: string[], label = ""): void => void out.push(...problems.map((p) => `step ${delta.step}${label}: ${p}`));
    if (!step) return at(["no such guide step"]);
    if (delta.step <= last) at(["steps are out of order"]);
    last = delta.step;
    at([...stepProblems(step, delta, before, after), ...sourceProblems(ctx, preview, delta.add, step, after), ...limitProblems(ctx, after)]);
    if (delta.miss && miss) at([...sourceProblems(ctx, preview, delta.miss.add, step, miss), ...limitProblems(ctx, miss)], " miss");
  });
  const finished = chain.steps.at(-1)?.after ?? chain.start;
  return [...out, ...legProblems(ctx, preview.base, recipe.result, finished).map((p) => `finished item: ${p}`)];
}

console.log("Recipe item previews");
ok("preview-data.json matches the snapshot (npm run build:preview-data)", JSON.stringify(buildPreviewData()) === JSON.stringify(data));
ok("every recipe has a preview", RECIPES.length > 0 && RECIPES.every((r) => r.preview !== undefined));
for (const recipe of RECIPES) {
  let problems: string[];
  try {
    resolvePreview(cat, data, recipe.preview, recipe.key, !recipe.base.type);
    problems = recipeProblems(recipe);
  } catch (e) {
    problems = [e instanceof Error ? e.message : String(e)];
  }
  ok(recipe.key, problems.length === 0, problems.join("; "));
}

console.log(failures === 0 ? "\nALL PASSED" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
