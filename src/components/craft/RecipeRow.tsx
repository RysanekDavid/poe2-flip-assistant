"use client";

import type { KeyboardEvent } from "react";
import { ChevronDown, ChevronRight, Hammer, type LucideIcon } from "lucide-react";
import { costOf } from "../../core/craftBudgetPick";
import type { BudgetFit, EntryCost } from "../../core/craftCostTier";
import { Button } from "../ui/Button";
import { Sparkline } from "../ui/Sparkline";
import { CostSummary, FitTag, RowCost } from "./cost/CostViews";
import { TIER_META } from "./cost/tierMeta";
import type { CraftBudget } from "./cost/useCraftBudget";
import { useRecipeQuote } from "./CraftQuotesContext";
import { isCraftable, type RecipeQuote } from "./craftQuote";
import { evLabel, type RecipeView } from "./craftView";
import { HotBadge } from "./HotBadge";
import { GateNote } from "./GateNote";
import { MarginBreakdown } from "./MarginBreakdown";
import { RecipeArt } from "./RecipeArt";
import { HitRateChip, recipeHitRate, StatusChip } from "./ProvenanceChips";
import { DurabilityTip } from "../farm/strategies/Durability";

export interface DomainMeta {
  title: string;
  icon: LucideIcon;
}

/** Anchor the budget panel scrolls to. */
export const recipeRowId = (key: string): string => `recipe-${key}`;

const USE_TIP =
  "Craft to use: gear for your own character. No resale margin is computed and the scanner never prices it; the materials show today's exchange prices.";

/** A craft-to-use recipe has no EV: say so in the EV column instead of a blank or a fake number. */
function UseCell() {
  return (
    <div className="ml-auto w-28 shrink-0 cursor-help text-right sm:ml-0" title={USE_TIP}>
      <div className="text-xs text-neutral-400">craft to use</div>
      <div className="text-sm font-medium text-neutral-300">no margin</div>
    </div>
  );
}

function EvCell({ q, ex }: { q: RecipeQuote; ex: number | null }) {
  if (q.recipe.purpose === "use") return <UseCell />;
  const { evDiv, quote, own } = q;
  // a losing or unconfirmed EV stays readable but muted: it is a number to review, not an offer
  const tone = evDiv == null ? "text-neutral-400" : isCraftable(q) ? "text-good" : evDiv < 0 ? "text-red-300/70" : "text-neutral-300";
  const margin = quote && evDiv != null ? `${((evDiv / costOf(quote)) * 100).toFixed(0)}% margin` : "";
  return (
    <div className="ml-auto w-28 shrink-0 text-right sm:ml-0" title="expected profit per attempt: hit% × result price − base (latest scan, or your own prices) − materials (today's exchange)">
      <div className="text-xs text-neutral-400">EV / attempt</div>
      <div className={`text-lg font-semibold tabular-nums ${tone}`}>{evLabel(evDiv, ex)}</div>
      <div className="text-xs tabular-nums text-neutral-400">{own.base || own.sale ? "your price" : margin}</div>
    </div>
  );
}

function scanLabel(r: RecipeView): string {
  if (r.purpose === "use") return "";
  const rep = r.report;
  if (!rep) return "not scanned yet";
  return rep.status === "ok" ? "" : rep.status.replace("-", " ");
}

function buttonTitle(r: RecipeView, craftable: boolean): string {
  if (craftable) return "open the interactive craft guide — shopping list, step by step, result into P&L";
  if (r.purpose === "use") return "open the step-by-step guide — craft to use, no margin";
  return "EV is negative or not confirmed yet — open the numbers before you spend";
}

interface Props {
  r: RecipeView;
  ex: number | null;
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  icons: Record<string, string>;
  meta: DomainMeta;
  intervalMin: number;
  cost: EntryCost;
  fit: BudgetFit;
  budget: CraftBudget;
  pickedClass: string | null;
}

/* Above the budget the art and EV fade; the name and "needs X more" keep readable contrast. */
const DIM = "opacity-50 saturate-50";

/** Domain, hit rate, check status and the cost of one try under the recipe's name. */
function RowMeta({ r, ex, meta, intervalMin, cost, fit, budget, pickedClass }: Omit<Props, "open" | "onToggle" | "onOpen" | "icons">) {
  const rep = r.report;
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-neutral-400">
      <span className="inline-flex items-center gap-1">
        <meta.icon aria-hidden className="h-3.5 w-3.5" />
        {meta.title}
      </span>
      <HotBadge hotFor={r.hotFor} picked={pickedClass} />
      <RowCost cost={cost} ex={ex} />
      <FitTag fit={fit} budget={budget} />
      <HitRateChip h={recipeHitRate(r)} live={r.provenance.hitRate} />
      <StatusChip p={r.provenance} />
      {r.provenance.durability && <DurabilityTip durability={r.provenance.durability} />}
      {scanLabel(r) && <span className="text-amber-300">· {scanLabel(r)}</span>}
      {rep?.status === "ok" && <GateNote r={r} intervalMin={intervalMin} />}
    </div>
  );
}

/** One recipe: art, name, cost, hit rate, gate note, EV trend + EV, and Craft (or Review). Expands inline. */
export function RecipeRow({ r, ex, open, onToggle, onOpen, icons, meta, intervalMin, cost, fit, budget, pickedClass }: Props) {
  const rep = r.report;
  const heroIcon = r.heroIcon ?? rep?.result?.icon ?? rep?.base?.icon ?? null;
  const quote = useRecipeQuote(r);
  const craftable = isCraftable(quote);
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    onToggle();
  };
  const dim = fit.kind === "over" && !open ? DIM : "";
  return (
    <div id={recipeRowId(r.key)} className={`scroll-mt-20 overflow-hidden rounded-lg border border-l-4 border-line bg-neutral-950/40 ${TIER_META[cost.tier].edge}`}>
      <div className="flex items-start gap-3 py-2.5 pl-3 sm:items-center">
        {/* beside the row's button, not inside it: the art opens its own preview */}
        <span className={`shrink-0 ${dim}`}>
          <RecipeArt r={r} liveIcon={heroIcon} />
        </span>
        <div role="button" tabIndex={0} aria-expanded={open} onClick={onToggle} onKeyDown={onKey} className="-my-2.5 flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-3 py-2.5 pr-3 hover:bg-neutral-800/30 sm:flex-nowrap">
          {/* phones: the name takes the first line, EV + button wrap under it */}
          <div className="min-w-0 flex-1 basis-full sm:basis-0">
            <div className={`truncate font-medium ${dim ? "text-neutral-400" : "text-neutral-100"}`}>{r.label}</div>
            <RowMeta r={r} ex={ex} meta={meta} intervalMin={intervalMin} cost={cost} fit={fit} budget={budget} pickedClass={pickedClass} />
          </div>
          {r.evHistory.length >= 2 && (
            <span title="EV trend across the last scans" className={dim}>
              <Sparkline data={r.evHistory} />
            </span>
          )}
          <div className={`ml-auto sm:ml-0 ${dim}`}>
            <EvCell q={quote} ex={ex} />
          </div>
          <Button
            variant={craftable ? "primary" : "secondary"}
            onClick={(e) => {
              e.stopPropagation();
              onOpen(); // the session lives at the top of the card
            }}
            title={buttonTitle(r, craftable)}
          >
            {craftable ? <Hammer aria-hidden className="h-4 w-4" /> : null}
            {craftable ? "Craft" : r.purpose === "use" ? "Guide" : "Review"}
          </Button>
          {open ? <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-neutral-400" /> : <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-neutral-400" />}
        </div>
      </div>
      {open && (
        <MarginBreakdown r={r} ex={ex} icons={icons} intervalMin={intervalMin} cost={<CostSummary cost={cost} fit={fit} budget={budget} ex={ex} />} />
      )}
    </div>
  );
}
