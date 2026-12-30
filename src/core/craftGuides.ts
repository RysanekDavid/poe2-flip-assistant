import { getMaterialPrices, type MaterialPrice } from "../db/craftQueries";
import { entityByExchangeId } from "./entities/load";
import { ALL_MATERIALS, type MaterialGroup } from "./craftMaterials";
import { priceMaterials } from "./craftLegPricing";
import {
  LISTED_RECIPES,
  RECIPES,
  WITHDRAWN_RECIPE_KEYS,
  recipePurpose,
  type CraftDomain,
  type CraftGuide,
  type CraftPurpose,
  type CraftRecipe,
} from "./craftRecipes";
import { provenanceViews } from "./craftProvenance/view";
import type { AuditStatus, ProvenanceView } from "./craftProvenance/schema";
import { hotClasses, hotInfo, type HotInfo } from "./craftDemand/hot";
import { demandFor, loadCraftDemand } from "./craftDemand/load";

/**
 * The read side of the Craft recipes: each listed recipe as a guide, with today's exchange price
 * per material. Nothing here says what a craft costs as a whole or what it pays — the model behind
 * those numbers was wrong, so no field that carries them leaves the server.
 */

/** The playbook without its market check, which argues from modelled margins. */
export type PlaybookGuide = Omit<CraftGuide, "marketCheck">;

/** Provenance without the modelled hit rate and without the creators' price and profit claims. */
export type GuideProvenance = Omit<ProvenanceView, "hitRate" | "creatorClaims">;

export interface GuideMaterial {
  id: string;
  label: string;
  group: MaterialGroup;
  /** Divine per unit; null while nothing prices it. */
  unitDiv: number | null;
  source: "ninja" | "manual";
  ageMin: number | null;
}

export interface RecipeGuide {
  key: string;
  label: string;
  domain: CraftDomain;
  purpose: CraftPurpose;
  hotFor: string[]; // classes this item is hot for, hottest first (craftDemand)
  heroIcon: string | null;
  baseLabel: string;
  guide: PlaybookGuide;
  provenance: GuideProvenance;
  materials: GuideMaterial[];
}

export interface RecipeGuides {
  recipes: RecipeGuide[];
  audit: AuditStatus;
  icons: Record<string, string>;
  hot: HotInfo;
  /** Recipes no longer listed, so a craft session saved on one can still be named. */
  withdrawn: Array<{ key: string; label: string }>;
}

function materialsOf(recipe: CraftRecipe, prices: Map<string, MaterialPrice>): GuideMaterial[] {
  return priceMaterials(recipe, prices).lines.map((line, i) => ({
    id: line.id,
    label: line.label,
    group: recipe.materials[i]!.material.group,
    unitDiv: line.unitDiv,
    source: line.source,
    ageMin: line.ageMin,
  }));
}

function provenanceOf(view: ProvenanceView): GuideProvenance {
  const { status, patchVerified, sources, kbRuleRefs, stale, steps, legality, durability } = view;
  return { status, patchVerified, sources, kbRuleRefs, stale, steps, legality, durability };
}

function playbookOf({ goal, shopping, phases, brick }: CraftGuide): PlaybookGuide {
  return { goal, shopping, phases, brick };
}

/** Item art for every registered material — chips and checklists render the actual item icons. */
function materialIcons(prices: ReadonlyMap<string, MaterialPrice>): Record<string, string> {
  const icons: Record<string, string> = {};
  for (const { id } of ALL_MATERIALS) {
    // a material without a price row still has its picture in the entity catalog
    const icon = prices.get(id)?.icon ?? entityByExchangeId(id)?.icon_url;
    if (icon) icons[id] = icon;
  }
  return icons;
}

export function craftGuides(league: string): RecipeGuides {
  // no attempt statistics: they only calibrate the hit rate, which is not sent
  const { views, audit } = provenanceViews(LISTED_RECIPES, new Map());
  const prices = getMaterialPrices(league, ALL_MATERIALS.map((m) => m.id));
  const recipes = LISTED_RECIPES.map((r): RecipeGuide => {
    const view = views.get(r.key);
    if (!view) throw new Error(`no provenance view for recipe ${r.key}`);
    return {
      key: r.key,
      label: r.label,
      domain: r.domain,
      purpose: recipePurpose(r),
      hotFor: hotClasses(demandFor(r)),
      heroIcon: r.heroIcon ?? null,
      baseLabel: r.base.label,
      guide: playbookOf(r.guide),
      provenance: provenanceOf(view),
      materials: materialsOf(r, prices),
    };
  });
  const withdrawn = RECIPES.filter((r) => WITHDRAWN_RECIPE_KEYS.has(r.key)).map(({ key, label }) => ({ key, label }));
  return { recipes, audit, icons: materialIcons(prices), hot: hotInfo(loadCraftDemand()), withdrawn };
}
