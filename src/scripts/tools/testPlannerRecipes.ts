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
import { BOUGHT_BASE_LIMIT } from "../../lib/tools/craftPlannerContractStart";
import { plannerClassSchema } from "../../lib/tools/plannerClasses";

/** Breach quality is asked for as quality, not as a target mod. */
const NOT_A_TARGET: ReadonlySet<string> = new Set(["EssenceBreach"]);
/** Routes the planner used to refuse or plan far too dear (div, snapshot prices, every bought base counted at the price the planner assumed). */
const MAX_DIV: Readonly<Record<string, number>> = {
  sword_2h_phys_attack_levels: 13,
  crossbow_phys_attack_levels: 16,
  dagger_phys_haste: 11,
  staff_spell_transcendent: 11,
  // the next two start from a fractured rare: 35-39 of it is the assumed price of fracturing that base yourself
  wand_alloy_crystallisation: 50,
  focus_spell_transcendent: 43,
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
const manyBases: string[] = [];
for (const [key, preview] of Object.entries(PREVIEWS)) {
  const targets = coreTargets(cat, key);
  if (targets.length === 0) continue;
  const itemClass = plannerClassSchema.parse(cat.bases[preview.base]?.itemClass);
  const req: PlanRequest = { itemClass, base: preview.base, ilvl: preview.ilvl, targets, includeUnverified: true, quality: null };
  tryPlan(cat, req, `${key} (clean)`);
  if (targets.length > 1) {
    const { totals, start } = tryPlan(cat, { ...req, start: { kind: "bought", carried: null, askDiv: null } }, `${key} (bought)`);
    assert.ok(totals.div && start.kind === "bought" && start.assumedDiv != null, `${key}: priced`);
    const all = totals.div.point + start.buys.point * start.assumedDiv;
    if (process.env.VERBOSE) console.log(`${key}: ${totals.div.point.toFixed(1)} div + ${start.buys.point.toFixed(1)} × ${start.assumedDiv.toFixed(2)} = ${all.toFixed(1)}`);
    if (start.buys.point > BOUGHT_BASE_LIMIT) manyBases.push(key);
    const max = MAX_DIV[key];
    if (max != null) assert.ok(all <= max, `${key}: ${all.toFixed(1)} div with its bases, the pin is ${max}`);
  }
  planned++;
}
for (const key of Object.keys(MAX_DIV)) assert.ok(PREVIEWS[key], `${key} is still a recipe`);
assert.ok(planned >= 40, `${planned} recipes planned`);
if (process.env.VERBOSE) console.log(`over ${BOUGHT_BASE_LIMIT} bought bases: ${manyBases.join(", ") || "none"}`);
console.log(`ALL PASS — planner vs recipes: ${planned} finished items planned from a clean and a bought base`);
