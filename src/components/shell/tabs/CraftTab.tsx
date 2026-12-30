"use client";

import { useMemo } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { CraftPnlPanel } from "../../CraftPnlPanel";
import { MaterialsPanel } from "../../MaterialsPanel";
import { RecipeGuideList } from "../../craft/RecipeGuideList";
import { RecipeGuidesProvider, useRecipeGuides } from "../../craft/RecipeGuidesContext";
import { MOD_POOL_LEGEND } from "../../../lib/tools/modPoolContract";
import { decodeItem, SHARE_PARAM } from "../../../lib/tools/shareItem";
import { ComputedLeague } from "../../ui/ComputedLeague";
import { PageHeader } from "../../ui/PageHeader";
import { PanelLoading } from "../PanelLoading";
import { TAB_ICONS } from "../tabIcons";
import { useTabRoute } from "../useTabRoute";

const CraftMovesTool = dynamic(() => import("../../craft/moves/CraftMovesTool").then((m) => m.CraftMovesTool), {
  loading: PanelLoading,
});

const RollSellTool = dynamic(() => import("../../craft/rollsell/RollSellTool").then((m) => m.RollSellTool), {
  loading: PanelLoading,
});

const CraftPlanPage = dynamic(() => import("../../craft/plan/CraftPlanPage").then((m) => m.CraftPlanPage), {
  loading: PanelLoading,
});

const ModPoolTool = dynamic(() => import("../../craft/modpool/ModPoolTool").then((m) => m.ModPoolTool), {
  loading: PanelLoading,
});

const RECIPES_LEGEND =
  "Each recipe is a guide: the item from base to finished, every step, the materials at today's exchange price for one, " +
  "and where the method came from. “Hot” marks items a large share of one class wears. Read-only — you craft by hand.";

const MOVES_LEGEND =
  "Moves are legal by the verified 0.5.x rules. No odds: PoE2 mod weights are not public, so cards rank by what the move does " +
  "and link Craft of Exile / poe2htc for estimates. Valuing an outcome spends one trade search with your POESESSID.";

/** The one league chip for the recipe view: every craft panel prices in the default league. */
function RecipesLeague() {
  const { data } = useRecipeGuides();
  return <ComputedLeague league={data?.computedLeague} />;
}

/** ?item=<base64url> from a share link; a malformed one is reported, never silently dropped. */
function useSharedItem(): { text: string | null; error: string | null } {
  const raw = useSearchParams().get(SHARE_PARAM);
  return useMemo(() => {
    if (raw == null) return { text: null, error: null };
    try {
      return { text: decodeItem(raw), error: null };
    } catch (e: unknown) {
      console.error("[craft] share link item unreadable", e);
      return { text: null, error: `this share link's item could not be read (${e instanceof Error ? e.message : String(e)})` };
    }
  }, [raw]);
}

function MovesView() {
  const shared = useSharedItem();
  return (
    <>
      <PageHeader
        title="Craft moves"
        purpose="Paste an item: its three next best moves, what they cost and what a hit is worth."
        legend={MOVES_LEGEND}
        art={TAB_ICONS.craft.src}
      />
      <p className="text-sm text-neutral-400">Craft moves does not know Forgemarks, Bloodmarks and reforging yet.</p>
      {shared.error && <p role="alert" className="text-sm text-bad">{shared.error}</p>}
      <CraftMovesTool initialText={shared.text} />
    </>
  );
}

function ModPoolView() {
  return (
    <>
      <PageHeader
        title="Mod pool"
        purpose="Pick a base: every mod it can roll at your item level, and what rare items with that mod are listed for."
        legend={MOD_POOL_LEGEND}
        art={TAB_ICONS.craft.src}
      />
      <ModPoolTool />
    </>
  );
}

function RecipesView() {
  return (
    // one shared /api/craft/guides poller for the header chip and the recipe list
    <RecipeGuidesProvider>
      <PageHeader
        title="Recipes"
        purpose="Step-by-step craft guides: the item, the steps and what each material costs today."
        legend={RECIPES_LEGEND}
        art={TAB_ICONS.craft.src}
        action={<RecipesLeague />}
      />
      <p className="text-sm text-neutral-400">Profit figures are off while the calculation is rebuilt.</p>
      <RecipeGuideList />
      <CraftPnlPanel />
      <MaterialsPanel />
    </RecipeGuidesProvider>
  );
}

/**
 * Craft tab: recipe guides (tool=recipes), an item's next best move (tool=moves), a base's
 * mod pool (tool=modpool), items worth rolling for one mod and selling (tool=rollsell), or the
 * craft plan (tool=planner; a notice while there is no plan file).
 */
export function CraftTab() {
  const { tool } = useTabRoute();
  if (tool === "moves") return <MovesView />;
  if (tool === "modpool") return <ModPoolView />;
  if (tool === "planner") return <CraftPlanPage />;
  if (tool === "rollsell") return <RollSellTool />;
  return <RecipesView />;
}
