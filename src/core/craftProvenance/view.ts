import type { CraftRecipe } from "../craftRecipes";
import { provenanceFor } from "../craftProvenanceData";
import { comparePatch } from "../tools/bossEv/schema";
import { entityById } from "../entities/load";
import { auditStatus, loadRecipeAudit } from "./audit";
import { effectiveHitRate, type AttemptStats } from "./calibration";
import { recipePatchStaleness, TOO_COMMON_NAMES, type StaleSubject } from "./patchStale";
import type { AuditStatus, ProvenanceView, RecipeAudit, StaleReason } from "./schema";

/** Everything the Craft tab shows about where a recipe came from and whether it still holds. */

const entityName = (id: string): string => entityById(id)?.name ?? id;

function auditEntry(key: string, recipes: Record<string, RecipeAudit>): RecipeAudit {
  const entry = recipes[key];
  // CI fails first (test:craft-provenance); a deploy without the entry is a release defect
  if (!entry) throw new Error(`recipe ${key} is missing from recipe-audit.json — run npm run craft:audit-recipes`);
  return entry;
}

function staleSubjects(recipes: readonly CraftRecipe[], audits: Record<string, RecipeAudit>): StaleSubject[] {
  return recipes.map((r) => ({
    key: r.key,
    patchVerified: provenanceFor(r.key).patchVerified,
    names: auditEntry(r.key, audits).entityRefs.map(entityName).filter((n) => !TOO_COMMON_NAMES.has(n)),
  }));
}

/** A recipe not re-checked since the game data moved on is stale even when no changed entity names it:
 *  a release can change the mod pools and odds underneath it. Hotfix letters don't count. */
export function gameDataStale(gameDataPatch: string, patchVerified: string): StaleReason[] {
  const release = (v: string): string => v.replace(/[a-z]+$/i, "");
  return comparePatch(release(gameDataPatch), release(patchVerified)) > 0 ? [{ kind: "game-data", version: gameDataPatch }] : [];
}

function viewFor(r: CraftRecipe, entry: RecipeAudit, inherited: StaleReason[], stats: AttemptStats | undefined): ProvenanceView {
  const prov = provenanceFor(r.key);
  const stale: StaleReason[] = [...inherited];
  if (entry.repoeChanged.length > 0) stale.push({ kind: "repoe", entities: entry.repoeChanged.map(entityName) });
  return {
    status: stale.length > 0 ? "stale" : prov.status,
    patchVerified: prov.patchVerified,
    sources: prov.sources,
    kbRuleRefs: prov.kbRuleRefs,
    stale,
    hitRate: effectiveHitRate(r, prov, stats),
    steps: entry.steps,
    legality: entry.verdict,
    durability: prov.durability ?? null,
    creatorClaims: prov.creatorClaims ?? [],
  };
}

export function provenanceViews(
  recipes: readonly CraftRecipe[],
  stats: ReadonlyMap<string, AttemptStats>,
): { views: Map<string, ProvenanceView>; audit: AuditStatus } {
  const audit = loadRecipeAudit();
  const patchStale = recipePatchStaleness(staleSubjects(recipes, audit.recipes));
  const views = new Map(recipes.map((r) => [r.key, viewFor(r, auditEntry(r.key, audit.recipes), [...gameDataStale(audit.game_data_patch, provenanceFor(r.key).patchVerified), ...(patchStale.get(r.key) ?? [])], stats.get(r.key))]));
  return { views, audit: auditStatus(audit) };
}
