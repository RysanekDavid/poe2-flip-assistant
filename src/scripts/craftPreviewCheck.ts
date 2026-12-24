/*
 * One recipe's preview held against every rule, shared by testCraftPreview and anything that needs
 * the same verdict (a mutation run over the preview data).
 */
import type { CraftRecipe } from "../core/craftRecipes";
import { flattenGuide } from "../core/craftRetry";
import type { PreviewData } from "../core/craftPreview/previewData";
import { recipePreviewSchema, type PreviewStep, type RecipePreview } from "../core/craftPreview/schema";
import { stateChain, type StateChain } from "../core/craftPreview/state";
import type { CraftCatalog } from "../core/tools/craftmoves/catalog";
import { coverageProblems, type Held } from "./craftPreviewCoverage";
import { baseProblems, legProblems, limitProblems, sourceProblems, stepProblems, type RuleCtx } from "./craftPreviewRules";

/** Every step's change is possible, from the states it really starts from — misses included. */
function chainProblems(ctx: RuleCtx, preview: RecipePreview, chain: StateChain): string[] {
  const guide = flattenGuide(ctx.recipe.guide);
  const out: string[] = [];
  let last = 0;
  preview.steps.forEach((delta: PreviewStep, i) => {
    const { before, after, miss, missPath } = chain.steps[i]!;
    const step = guide[delta.step - 1]?.step;
    const at = (problems: string[], label = ""): void => void out.push(...problems.map((p) => `step ${delta.step}${label}: ${p}`));
    if (!step) return at(["no such guide step"]);
    if (delta.step <= last) at(["steps are out of order"]);
    last = delta.step;
    at([...stepProblems(step, delta, before, after), ...sourceProblems(ctx, preview, delta.add, step, after), ...limitProblems(ctx, after)]);
    if (delta.miss && miss) at([...sourceProblems(ctx, preview, delta.miss.add, step, miss), ...limitProblems(ctx, miss)], " miss");
    for (const carried of missPath) at(limitProblems(ctx, carried.state), ` miss, carried to step ${carried.step}`);
  });
  return out;
}

/** Nothing a step spends or warns about is left out of the preview. */
function missingProblems(recipe: CraftRecipe, preview: RecipePreview): string[] {
  let held: Held = { quality: preview.start.quality, sockets: preview.start.sockets };
  return flattenGuide(recipe.guide).flatMap(({ step }, i) => {
    const delta = preview.steps.find((s) => s.step === i + 1);
    const problems = coverageProblems(step, delta, held).map((p) => `step ${i + 1} ${p}`);
    if (delta && !delta.optional && !delta.afterMiss) held = { quality: delta.quality ?? held.quality, sockets: delta.sockets ?? held.sockets };
    return problems;
  });
}

/** Everything wrong with one recipe's preview; empty when it holds. */
export function recipeProblems(cat: CraftCatalog, data: PreviewData, recipe: CraftRecipe): string[] {
  const preview = recipePreviewSchema.parse(recipe.preview);
  const base = cat.bases[preview.base];
  if (!base) return [`base ${preview.base} is not in the craft catalog`];
  const ctx: RuleCtx = { cat, data, recipe, itemClass: base.itemClass };
  const chain = stateChain(preview, recipe.key);
  const out = [...baseProblems(ctx, preview, chain.start), ...sourceProblems(ctx, preview, preview.start.lines, null, chain.start), ...limitProblems(ctx, chain.start)];
  out.push(...chainProblems(ctx, preview, chain), ...missingProblems(recipe, preview));
  if (chain.finished.lines.some(({ line }) => "hidden" in line)) out.push("finished item: still has an unrevealed modifier");
  return [...out, ...legProblems(ctx, preview.base, recipe.result, chain.finished).map((p) => `finished item: ${p}`)];
}
