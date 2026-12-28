import { CircleHelp } from "lucide-react";
import type { TierKey } from "../../../core/craftCostTier";
import { TIER_META } from "./tierMeta";

const WHY = "Cost of one try: the base plus its materials in whole orbs. The thresholds are our own judgement.";

/** The tier's currency art; a stack overlaps like a pile in the stash. Decorative beside a label. */
export function TierArt({ tier, small = false }: { tier: TierKey; small?: boolean }) {
  const meta = TIER_META[tier];
  const size = small ? "h-4 w-4" : "h-6 w-6";
  if (!meta.art) return <CircleHelp aria-hidden className={`${size} shrink-0 text-neutral-400`} />;
  return (
    <span aria-hidden className="inline-flex shrink-0 -space-x-2">
      {Array.from({ length: meta.stack }, (_, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- poecdn currency art, fixed small size
        <img key={i} src={meta.art!} alt="" className={`${size} object-contain`} />
      ))}
    </span>
  );
}

export function TierChip({ tier }: { tier: TierKey }) {
  const meta = TIER_META[tier];
  return (
    <span className={`inline-flex items-center gap-1 rounded border px-1.5 text-xs ${meta.chip} ${meta.text}`} title={`${meta.range}. ${WHY}`}>
      <TierArt tier={tier} small />
      {meta.label}
    </span>
  );
}

/** Section heading of the recipe list. */
export function TierHeader({ tier, count }: { tier: TierKey; count: number }) {
  const meta = TIER_META[tier];
  return (
    <h4 className={`flex items-center gap-2 border-l-4 pl-2 pt-1 text-sm font-semibold uppercase tracking-wide ${meta.edge} ${meta.text}`} title={WHY}>
      <TierArt tier={tier} />
      {meta.label}
      <span className="text-xs font-normal normal-case tracking-normal text-neutral-400">
        {meta.range} · {count}
      </span>
    </h4>
  );
}
