"use client";

import { Flame } from "lucide-react";

const NAMED = 2;

/** "hot · Titan, Warbringer +3"; the picked class always comes first. Nothing when no class relies on the item. */
export function HotBadge({ hotFor, picked }: { hotFor: readonly string[]; picked: string | null }) {
  if (hotFor.length === 0) return null;
  const ordered = picked !== null && hotFor.includes(picked) ? [picked, ...hotFor.filter((c) => c !== picked)] : hotFor;
  const more = ordered.length - NAMED;
  return (
    <span title={`Hot item for: ${ordered.join(", ")}`} className="inline-flex items-center gap-1 rounded border border-orange-400/40 bg-orange-400/10 px-1.5 py-0.5 font-medium text-orange-200">
      <Flame aria-hidden className="h-3.5 w-3.5" />
      hot · {ordered.slice(0, NAMED).join(", ")}
      {more > 0 ? ` +${more}` : ""}
    </span>
  );
}
