"use client";

import { CURRENCY_ART } from "../../../lib/currencyArt";
import { fmtSmart } from "../../../lib/format";
import type { RateTile } from "../../../lib/marketOverview";
import { Converter } from "../../MarketStatus";
import { GameImg } from "../../ui/GameImg";
import { Sparkline } from "../../ui/Sparkline";
import { changeTone, fmtChange } from "./pricesView";

const ORB: Record<RateTile["base"] | RateTile["quote"], { art: string; name: string }> = {
  divine: { art: CURRENCY_ART.div, name: "Divine Orb" },
  exalted: { art: CURRENCY_ART.ex, name: "Exalted Orb" },
  chaos: { art: CURRENCY_ART.chaos, name: "Chaos Orb" },
};

function Change({ label, pct }: { label: string; pct: number | null }) {
  return (
    <span className="inline-flex items-baseline gap-1">
      <span className="text-neutral-500">{label}</span>
      <span className={`tabular-nums ${changeTone(pct)}`}>{pct === null ? "—" : fmtChange(pct)}</span>
    </span>
  );
}

function Tile({ tile }: { tile: RateTile }) {
  const base = ORB[tile.base];
  const quote = ORB[tile.quote];
  return (
    <li className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-line bg-surface/60 px-4 py-3" title={`What one ${base.name} costs in ${quote.name}s`}>
      <span className="grid gap-1">
        <span className="flex items-center gap-1.5 text-xl font-semibold tabular-nums text-neutral-100">
          <span className="text-base font-normal text-neutral-400">1</span>
          <GameImg src={base.art} alt={base.name} className="h-7 w-7 object-contain" />
          <span className="text-base font-normal text-neutral-500">=</span>
          {fmtSmart(tile.value)}
          <GameImg src={quote.art} alt={quote.name} className="h-7 w-7 object-contain" />
        </span>
        <span className="flex gap-3 text-xs">
          <Change label="24 h" pct={tile.change24h} />
          <Change label="7 days" pct={tile.change7d} />
        </span>
      </span>
      {tile.line && <Sparkline data={tile.line} width={96} height={36} />}
    </li>
  );
}

/** The three rates every price is quoted in, each with where it has been this week. */
export function MarketTiles({ tiles }: { tiles: readonly RateTile[] }) {
  if (tiles.length === 0) return <p className="text-sm text-neutral-400">No currency rates yet. They appear after the next price update.</p>;
  const perDivine = (quote: RateTile["quote"]): number | undefined => tiles.find((t) => t.base === "divine" && t.quote === quote)?.value;
  const exaltPerDivine = perDivine("exalted");
  const chaosPerDivine = perDivine("chaos");
  return (
    <div className="grid gap-3">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <Tile key={`${t.base}-${t.quote}`} tile={t} />
        ))}
      </ul>
      {/* wide screens have it in the header */}
      {exaltPerDivine !== undefined && chaosPerDivine !== undefined && (
        <Converter rates={{ exaltPerDivine, chaosPerDivine }} className="flex-wrap justify-self-start lg:hidden" />
      )}
    </div>
  );
}
