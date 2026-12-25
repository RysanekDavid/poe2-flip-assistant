import { computeMargin, computeNearMiss, RETURN_FLAG_MULTIPLE } from "../../core/craftValuation";
import type { NearMiss } from "../../core/craftRecipes";
import { useRecipeQuote } from "./CraftQuotesContext";
import type { RecipeQuote } from "./craftQuote";
import { evLabel, priceLabel, type RecipeView } from "./craftView";
import { NearMissLine } from "./NearMissLine";
import { basisWord, pct, recipeHitRate } from "./ProvenanceChips";

/** The scan's distance to profit, redone with today's material prices like every other number on the card. */
export function nearMissToday(q: RecipeQuote): NearMiss | null {
  const { report } = q.recipe;
  if (!q.quote || !report?.nearMiss || !report.base || !report.result?.band) return null;
  return computeNearMiss(q.quote.baseDiv, report.result.band, q.quote.materialsDiv, q.quote.hitRate, { base: report.base, result: report.result });
}

function EvFormula({ q, ex }: { q: RecipeQuote; ex: number | null }) {
  if (!q.quote) return null;
  const { baseDiv, materialsDiv, saleDiv, hitRate } = q.quote;
  const { evDiv, returnFlagged } = computeMargin(baseDiv, saleDiv, materialsDiv, hitRate);
  return (
    <p className="rounded-md bg-neutral-950/50 px-3 py-2 text-xs text-neutral-400">
      <span className="text-neutral-500">EV = </span>
      hit {pct(hitRate)} ({basisWord(recipeHitRate(q.recipe))}) × {priceLabel(saleDiv, ex)}
      {q.own.sale && " (your price)"}
      {returnFlagged && (
        <span className="text-amber-500" title={`hit × result is over ${RETURN_FLAG_MULTIPLE}× the attempt cost — plausible for cheap bases, but open the result search and check the asks are real`}>
          {" "}(&gt;{RETURN_FLAG_MULTIPLE}× cost — verify)
        </span>
      )}
      <span className="text-neutral-500"> − </span>base {priceLabel(baseDiv, ex)}
      {q.own.base && " (your price)"}
      <span className="text-neutral-500"> − </span>mats {priceLabel(materialsDiv, ex)}
      <span className="text-neutral-500"> = </span>
      <span className={`font-semibold ${evDiv >= 0 ? "text-emerald-400" : "text-bad"}`}>{evLabel(evDiv, ex)}</span>
      <span className="text-neutral-500"> / attempt</span>
    </p>
  );
}

/**
 * The market gate for a recipe with no sale price, scanned or typed: with the base and materials
 * priced, say what a hit would have to sell for instead of showing no number at all.
 */
function UnpricedBreakEven({ q, ex }: { q: RecipeQuote; ex: number | null }) {
  const hit = recipeHitRate(q.recipe);
  if (q.recipe.purpose !== "sell" || q.baseDiv == null || q.materialsDiv == null || q.saleDiv != null || !(hit.effective > 0)) return null;
  const cost = q.baseDiv + q.materialsDiv;
  return (
    <p className="rounded-md border border-neutral-800 bg-neutral-950/50 px-3 py-2 text-xs text-neutral-400">
      result unpriced — a hit must sell for ≥ <span className="tabular-nums text-neutral-200">{priceLabel(cost / hit.effective, ex)}</span>{" "}
      <span className="text-neutral-500">
        (cost {priceLabel(cost, ex)} ÷ hit {pct(hit.effective)} {basisWord(hit)})
      </span>
    </p>
  );
}

/** How the EV is made up and how far it is from profit, all from the one quote the row shows. */
export function EvBreakdown({ r, ex }: { r: RecipeView; ex: number | null }) {
  const q = useRecipeQuote(r);
  const near = nearMissToday(q);
  return (
    <>
      <EvFormula q={q} ex={ex} />
      {near && r.report?.result && <NearMissLine nm={near} result={r.report.result} gate={{ ok: q.trusted, reasons: q.held }} ex={ex} basis={basisWord(recipeHitRate(r))} />}
      <UnpricedBreakEven q={q} ex={ex} />
    </>
  );
}
