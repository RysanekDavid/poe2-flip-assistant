"use client";

import { useCraftQuotes, useRecipeQuote } from "./CraftQuotesContext";
import type { ManualLeg } from "./craftQuote";
import { evLabel, type RecipeView } from "./craftView";
import { MoneyField } from "./MoneyField";

const LEG_LABEL: Record<ManualLeg, string> = { base: "base costs", sale: "a hit sells for" };

function LegField({ recipeKey, leg }: { recipeKey: string; leg: ManualLeg }) {
  const { manual, setManual } = useCraftQuotes();
  const price = manual[recipeKey]?.[leg] ?? null;
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm text-neutral-300">
      {LEG_LABEL[leg]}
      <MoneyField value={price} defaultUnit="div" onChange={(next) => setManual(recipeKey, leg, next)} label={LEG_LABEL[leg]} />
      {price && <span className="text-xs text-neutral-400">entered {new Date(price.at).toLocaleDateString()}</span>}
    </span>
  );
}

/** Your own price for a leg the scan could not price. A scanned price always wins, so its field is not offered. */
export function ManualPriceForm({ r }: { r: RecipeView }) {
  const { rates } = useCraftQuotes();
  const { evDiv, own, missing, held } = useRecipeQuote(r);
  const legs: ManualLeg[] = [...(r.report?.base ? [] : (["base"] as const)), ...(r.report?.result ? [] : (["sale"] as const))];
  if (r.purpose !== "sell" || legs.length === 0) return null;
  return (
    <section aria-label="your own prices" className="space-y-2 rounded-md border border-neutral-800 bg-neutral-950/40 p-3">
      <p className="text-xs text-neutral-400">The scan has no price here. Enter what you see on trade; it stays in this browser, a scanned price takes over when there is one, and it is not ranked after 3 days.</p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {legs.map((leg) => (
          <LegField key={leg} recipeKey={r.key} leg={leg} />
        ))}
        {(own.base || own.sale) && (
          <span className="text-sm text-neutral-300">
            {evDiv != null ? (
              <>
                per attempt <span className={`font-semibold tabular-nums ${evDiv > 0 ? "text-good" : "text-bad"}`}>{evLabel(evDiv, rates.exaltPerDivine)}</span>
              </>
            ) : (
              `still missing: ${missing.join(", ")}`
            )}
          </span>
        )}
      </div>
      {(own.base || own.sale) && held.length > 0 && <p className="text-xs text-amber-300">Not ranked: {held.join(" · ")}</p>}
    </section>
  );
}
