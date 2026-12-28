"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { CraftSessionInline } from "./CraftSessionWizard";
import { RecipeDurabilityNote } from "./DurabilityNote";
import { HotBadge } from "./HotBadge";
import { LogAttempt } from "./LogAttempt";
import { MaterialsTable } from "./MaterialsTable";
import { StatusChip } from "./ProvenanceChips";
import { RecipeArt } from "./RecipeArt";
import { RecipeShowcase } from "./RecipeShowcase";
import { DOMAIN_TITLE } from "./recipeOrder";
import { SourcesList } from "./SourcesList";
import type { RecipeView } from "./craftView";

export const recipeRowId = (key: string): string => `recipe-${key}`;

interface RowProps {
  r: RecipeView;
  ex: number | null;
  icons: Record<string, string>;
  pickedClass: string | null;
  open: boolean;
  onToggle: (key: string) => void;
}

/** The guide itself: the item, the steps, the materials and where the method came from. */
function GuideCard({ r, ex, icons }: Pick<RowProps, "r" | "ex" | "icons">) {
  return (
    <div className="space-y-3 border-t border-neutral-800 bg-neutral-950/30 p-2 sm:p-4">
      <RecipeShowcase r={r} icons={icons} />
      <CraftSessionInline r={r} ex={ex} icons={icons} />
      <LogAttempt recipeKey={r.key} />
      <MaterialsTable r={r} ex={ex} icons={icons} />
      {r.provenance.durability && <RecipeDurabilityNote d={r.provenance.durability} />}
      <SourcesList p={r.provenance} />
    </div>
  );
}

export function RecipeGuideRow({ r, ex, icons, pickedClass, open, onToggle }: RowProps) {
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <li id={recipeRowId(r.key)} className="overflow-hidden rounded-lg border border-line bg-neutral-950/60">
      <div className="flex flex-wrap items-center gap-3 p-2.5">
        <RecipeArt r={r} liveIcon={r.heroIcon} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-neutral-100">{r.label}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-neutral-400">
            <span>{DOMAIN_TITLE[r.domain]}</span>
            {r.purpose === "use" && <span>craft to use</span>}
            <HotBadge hotFor={r.hotFor} picked={pickedClass} />
            <StatusChip p={r.provenance} />
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => onToggle(r.key)}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-sm text-neutral-200 hover:border-amber-400/50 hover:text-amber-100"
        >
          <Chevron aria-hidden className="h-4 w-4" /> {open ? "Close" : "Guide"}
        </button>
      </div>
      {open && <GuideCard r={r} ex={ex} icons={icons} />}
    </li>
  );
}
