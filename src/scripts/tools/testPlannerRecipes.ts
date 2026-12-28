/* The planner against our own recipes: every finished item a recipe promises must be plannable, from a
 * clean base and from a bought one. A refusal here means the planner lacks a method a creator uses.
 * "Core" = the mods the route itself writes (guaranteed, crafted, desecrated); the lucky extras are the
 * recipe's sale targets, not its route. Prices: the dated snapshot craft:eval uses, 0.5 div when absent. */
import assert from "node:assert/strict";
import { ALL_PREVIEWS } from "../../core/craftPreview/allPreviews";
import type { RecipePreview } from "../../core/craftPreview/schema";
import { stateChain } from "../../core/craftPreview/state";
import { readPriceSnapshot } from "../../core/research/craftMining/goldenLoad";
import { loadCraftCatalog, type CraftCatalog } from "../../core/tools/craftmoves/catalog";
import { PLANNER_MATERIAL_IDS } from "../../core/tools/planner/materialIds";
import { planCraft, PlanRejectedError } from "../../core/tools/planner/plan";
import type { PlanRequest, PlanResponse } from "../../lib/tools/craftPlannerContract";
import { plannerClassSchema } from "../../lib/tools/plannerClasses";

/** Breach quality is asked for as quality, not as a target mod. */
const NOT_A_TARGET: ReadonlySet<string> = new Set(["EssenceBreach"]);
/** Routes the planner used to refuse or plan five times too dear (div, bought base, snapshot prices). */
const MAX_DIV: Readonly<Record<string, number>> = {
  sword_2h_phys_attack_levels: 12,
  crossbow_phys_attack_levels: 12,
  dagger_phys_haste: 5,
  staff_spell_transcendent: 10,
  focus_spell_transcendent: 10,
  wand_alloy_crystallisation: 15,
};

const PREVIEWS: Readonly<Record<string, RecipePreview>> = ALL_PREVIEWS;
const snap = readPriceSnapshot();
const prices = new Map(Object.entries(snap.prices));
for (const id of PLANNER_MATERIAL_IDS) if (!prices.has(id)) prices.set(id, 0.5);

function coreTargets(cat: CraftCatalog, key: string): PlanRequest["targets"] {
  const lines = stateChain(PREVIEWS[key]!, key).finished.lines;
  return lines.flatMap((l) => {
    if (!("mod" in l.line)) return [];
    const id = l.line.mod;
    if (NOT_A_TARGET.has(id) || (!l.line.origin && l.line.target)) return [];
    const mod = cat.mods[id];
    assert.ok(mod, `${key}: ${id} is in the catalog`);
    return [{ family: mod.family, side: mod.side, minModId: id, fractured: l.fractured }];
  });
}

function tryPlan(cat: CraftCatalog, req: PlanRequest, label: string): PlanResponse {
  try {
    return planCraft(req, { cat, prices, exaltPerDivine: snap.exaltPerDivine, league: "Test", now: new Date(), budget: { searchMs: 20_000, alternativesMs: 1, now: () => performance.now() } });
  } catch (e: unknown) {
    const why = e instanceof PlanRejectedError ? e.issues.map((i) => i.message).join("; ") : "";
    throw new Error(`${label}: ${e instanceof Error ? e.message : String(e)} ${why}`, { cause: e });
  }
}

const cat = loadCraftCatalog();
let planned = 0;
for (const [key, preview] of Object.entries(PREVIEWS)) {
  const targets = coreTargets(cat, key);
  if (targets.length === 0) continue;
  const itemClass = plannerClassSchema.parse(cat.bases[preview.base]?.itemClass);
  const req: PlanRequest = { itemClass, base: preview.base, ilvl: preview.ilvl, targets, includeUnverified: true, quality: null };
  tryPlan(cat, req, `${key} (clean)`);
  if (targets.length > 1) {
    const div = tryPlan(cat, { ...req, start: { kind: "bought", carried: null, askDiv: null } }, `${key} (bought)`).totals.div;
    assert.ok(div, `${key}: priced`);
    const max = MAX_DIV[key];
    if (max != null) assert.ok(div.point <= max, `${key}: ${div.point.toFixed(1)} div of materials, the creators' route costs less than ${max}`);
  }
  planned++;
}
for (const key of Object.keys(MAX_DIV)) assert.ok(PREVIEWS[key], `${key} is still a recipe`);
assert.ok(planned >= 40, `${planned} recipes planned`);
console.log(`ALL PASS — planner vs recipes: ${planned} finished items planned from a clean and a bought base`);
