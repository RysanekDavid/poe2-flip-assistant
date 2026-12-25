import { evLabel, priceLabel, type RecipeView } from "./craftView";
import { useRecipeQuote } from "./CraftQuotesContext";
import { basisWord, pct, recipeHitRate } from "./ProvenanceChips";

/** Cost, sale price and hit rate beside the item, from the same quote as the breakdown below. */

/** Why a price is missing, in the report's own terms; null when nothing is. */
function missingReason(r: RecipeView): string | null {
  if (r.purpose === "use") return null;
  const rep = r.report;
  if (!rep) return "not scanned yet";
  if (rep.status !== "ok") return rep.status.replace("-", " ");
  return rep.base && rep.result ? null : "a leg found no listing that passed its price floor";
}

function Fact({ label, value, tone = "text-neutral-100" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-xs uppercase tracking-wide text-neutral-400">{label}</dt>
      <dd className={`text-base font-semibold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

export function RecipeFacts({ r, ex }: { r: RecipeView; ex: number | null }) {
  const hit = recipeHitRate(r);
  const sells = r.purpose === "sell";
  const { baseDiv, materialsDiv, saleDiv, evDiv: ev, own, missing } = useRecipeQuote(r);
  // a scan that worked can still wait for a material with no price today
  const reason = ev != null || !sells ? null : (missingReason(r) ?? `no price for: ${missing.join(", ")}`);
  return (
    <dl className="space-y-1.5 rounded-md border border-neutral-800 bg-neutral-950/40 p-3">
      <Fact label={own.base ? "base · your price" : "base"} value={priceLabel(baseDiv, ex)} />
      <Fact label="materials" value={priceLabel(materialsDiv, ex)} />
      {sells ? <Fact label={own.sale ? "sells for · your price" : "sells for"} value={priceLabel(saleDiv, ex)} /> : <Fact label="sells for" value="craft to use" tone="text-neutral-300" />}
      <Fact label={`hit rate · ${basisWord(hit)}`} value={hit.effective > 0 ? pct(hit.effective) : "—"} />
      {sells && <Fact label="EV / attempt" value={ev == null ? "—" : evLabel(ev, ex)} tone={ev != null && ev >= 0 ? "text-good" : "text-neutral-300"} />}
      {reason && <p className="text-xs text-amber-300">{reason}</p>}
    </dl>
  );
}
