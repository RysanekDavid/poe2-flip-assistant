"use client";

import { Button } from "../ui/Button";
import { MatIcon, priceLabel, type RecipeView } from "./craftView";

function GoalAndBase({ r }: { r: RecipeView }) {
  return (
    <>
      <div className="rounded-md border-l-4 border-emerald-500 bg-emerald-950/20 py-2.5 pl-3 pr-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-400">the goal</p>
        <p className="mt-0.5 text-sm text-emerald-100">{r.guide.goal}</p>
      </div>
      <div className="rounded-md border border-neutral-800 bg-neutral-950/40 p-3">
        <p className="text-sm font-medium text-neutral-200">1× base — {r.baseLabel}</p>
        <p className="mt-1 text-xs text-neutral-400">{r.guide.shopping}</p>
      </div>
    </>
  );
}

interface ChecklistProps {
  r: RecipeView;
  ex: number | null;
  icons: Record<string, string>;
  bought: ReadonlySet<string>;
  toggle: (id: string) => void;
}

/** What to have in the stash, at today's price for one of each. How many a craft takes is luck. */
function ShoppingChecklist({ r, ex, icons, bought, toggle }: ChecklistProps) {
  const mats = r.materials;
  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
        shopping list — tick off as you buy ({mats.filter((m) => bought.has(m.id)).length}/{mats.length}) · price of one
      </p>
      <ul className="space-y-1">
        {mats.map((m) => (
          <li key={m.id}>
            <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm text-neutral-300 hover:bg-neutral-800/50">
              <input type="checkbox" checked={bought.has(m.id)} onChange={() => toggle(m.id)} />
              <span className={`inline-flex items-center gap-1.5 ${bought.has(m.id) ? "text-neutral-500 line-through" : ""}`}>
                <MatIcon icon={icons[m.id] ?? null} size={6} />
                {m.label}
              </span>
              <span className="ml-auto text-xs tabular-nums text-neutral-400">{priceLabel(m.unitDiv, ex)}</span>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Shopping screen: goal, base, checklist and the start button. */
export function ShopScreen({ onStart, ...list }: ChecklistProps & { onStart: () => void }) {
  return (
    <div className="space-y-4 p-4">
      <GoalAndBase r={list.r} />
      <ShoppingChecklist {...list} />
      {/* Always clickable — an expert with everything in the stash shouldn't be forced to tick boxes. */}
      <Button variant="primary" className="w-full" onClick={onStart}>
        start crafting →
      </Button>
    </div>
  );
}
