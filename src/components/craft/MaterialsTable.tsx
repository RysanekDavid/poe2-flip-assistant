"use client";

import { MatIcon, priceLabel, type RecipeView } from "./craftView";

function ageLabel(min: number | null): string {
  if (min == null) return "manual";
  if (min < 1) return "just now";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

/** Which guide step touches each material first — the table sorts and numbers by it, so the
 *  list reads as "use in this order", not as an arbitrary inventory dump. */
function usageOrder(r: RecipeView): Map<string, number> {
  const useOrder = new Map<string, number>();
  let stepNo = 0;
  for (const phase of r.guide.phases) {
    for (const step of phase.steps) {
      stepNo += 1;
      for (const m of step.mats ?? []) if (!useOrder.has(m.id)) useOrder.set(m.id, stepNo);
    }
  }
  return useOrder;
}

/** The materials in the order the craft uses them, each at today's price for one. */
export function MaterialsTable({ r, ex, icons }: { r: RecipeView; ex: number | null; icons: Record<string, string> }) {
  const useOrder = usageOrder(r);
  const rows = [...r.materials].sort((a, b) => (useOrder.get(a.id) ?? 99) - (useOrder.get(b.id) ?? 99));
  return (
    <div className="overflow-x-auto rounded-md border border-neutral-800">
      <table className="w-full text-sm">
        <thead className="bg-neutral-950/60 text-neutral-400">
          <tr className="text-left">
            <th className="px-3 py-1.5 font-medium" title="which step of the craft uses it first">step</th>
            <th className="px-3 py-1.5 font-medium">material</th>
            <th className="px-3 py-1.5 text-right font-medium">price of one</th>
            <th className="px-3 py-1.5 text-right font-medium">source</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-800/60 text-neutral-300">
          {rows.map((m) => (
            <tr key={m.id}>
              <td className="px-3 py-1.5 tabular-nums text-neutral-500">{useOrder.get(m.id) ?? "—"}</td>
              <td className="px-3 py-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <MatIcon icon={icons[m.id] ?? null} size={5} />
                  {m.label}
                </span>
              </td>
              <td className="px-3 py-1.5 text-right tabular-nums">{priceLabel(m.unitDiv, ex)}</td>
              <td className={`px-3 py-1.5 text-right text-xs ${m.source === "manual" ? "text-amber-500" : "text-neutral-500"}`}>
                {m.source} · {ageLabel(m.ageMin)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
