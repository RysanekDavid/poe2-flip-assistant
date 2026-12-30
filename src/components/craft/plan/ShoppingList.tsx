"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { ItemArt } from "../../ui/ItemArt";
import { chosenStart, type DocStart } from "./answerModel";
import { itemWord } from "./figures";
import { money } from "./money";
import { priceSource } from "./priceSource";

/** What the craft takes from the stash, so a player can get it before the first click. */

const SHOWN = 6;

const amount = (used: number): string => (used < 0.95 ? "now and then" : `about ${Math.round(used)}`);

function Row({ material, plan }: { material: NonNullable<DocStart["materials"]>[number]; plan: ServedPlan }) {
  const quote = plan.document.prices.materials.find((p) => p.id === material.id);
  return (
    <li className="flex items-center gap-2 rounded-md border border-line bg-neutral-950/60 px-2 py-1.5 text-sm">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center">
        {plan.icons[material.id] ? <ItemArt src={plan.icons[material.id]!} size={8} /> : <Sparkles aria-hidden className="h-5 w-5 text-neutral-400" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-neutral-100">{material.label}</span>
        <span className="block text-xs text-neutral-400">
          {amount(material.used)} · {money(material.cost, plan.exaltPerDivine)}
          {quote && <span className={material.assumed ? "text-amber-200" : undefined}> · {priceSource(quote)}</span>}
        </span>
      </span>
    </li>
  );
}

function intro(plan: ServedPlan, start: DocStart): string {
  const word = itemWord(plan.document);
  const sells = plan.document.mode === "sell";
  const bases = sells ? start.basesPerSale : start.basesPerFinished;
  const until = sells ? "up to one sale" : `up to one finished ${word}`;
  const whole = Math.max(1, Math.round(bases ?? 1));
  const count = start.owned || bases === undefined || bases === null ? "" : ` That includes about ${whole} ${whole === 1 ? "base" : "bases"}.`;
  return `Used on average ${until}, with the cost of all of it.${count} Luck can ask for much more, so buy as you go.`;
}

export function ShoppingList({ plan }: { plan: ServedPlan }) {
  const [all, setAll] = useState(false);
  const start = chosenStart(plan.document);
  const materials = start?.materials;
  if (!start || !materials || materials.length === 0) return null;
  return (
    <section aria-label="what to have ready" className="space-y-2">
      <h3 className="text-lg font-semibold text-neutral-100">What to have ready</h3>
      <p className="text-sm text-neutral-400">{intro(plan, start)}</p>
      <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {(all ? materials : materials.slice(0, SHOWN)).map((m) => (
          <Row key={m.id} material={m} plan={plan} />
        ))}
      </ul>
      {materials.length > SHOWN && (
        <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className="rounded text-sm text-neutral-400 underline decoration-dotted underline-offset-2 hover:text-neutral-100">
          {all ? "show fewer" : `show all ${materials.length}`}
        </button>
      )}
    </section>
  );
}
