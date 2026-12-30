"use client";

import { useState } from "react";
import { MousePointerClick } from "lucide-react";
import { AlertTicker } from "../../AlertTicker";
import { DiscoverTable } from "../../DiscoverTable";
import { TopFlipsLegend } from "../../DiscoverColumns";
import { SpreadTable } from "../../SpreadTable";
import { FlipDetailCard } from "../../flip/FlipDetailCard";
import { WatchTopFlipsButton } from "../../flip/WatchTopFlipsButton";
import type { FlipSelection } from "../../flip/flipTypes";
import { PriceChart } from "../../PriceChart";
import { PositionsPanel } from "../../PositionsPanel";
import { FlipLog } from "../../FlipLog";
import { EmptyState } from "../../ui/EmptyState";
import { PageHeader } from "../../ui/PageHeader";
import { LeagueStartPanel } from "../../exchange/LeagueStartPanel";
import { TAB_ICONS } from "../tabIcons";

/** Currency Exchange flips: find a flip, plan it, track the position, log the result. */
export function FlipsTab() {
  const [selected, setSelected] = useState<FlipSelection | null>(null);

  // The plan opens below the flips table; bring it into view without jumping when it already is.
  const selectItem = (s: FlipSelection) => {
    setSelected(s);
    requestAnimationFrame(() =>
      document.getElementById("flip-plan")?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  };

  return (
    <>
      <PageHeader
        title="Flips"
        purpose="Buy an item with one currency, sell it for another, keep the difference. Pick a flip to see its plan."
        legend={<TopFlipsLegend />}
        art={TAB_ICONS.flips.src}
        action={<WatchTopFlipsButton />}
      />
      <AlertTicker />
      {/* first days of a league: what past league starts did next; nothing otherwise */}
      <LeagueStartPanel />
      <DiscoverTable selectedId={selected?.row.itemId} onSelect={selectItem} />
      <div id="flip-plan" className="scroll-mt-[var(--shell-h,0px)]">
        {selected ? (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <FlipDetailCard selection={selected} />
            <PriceChart itemId={selected.row.itemId} itemName={selected.row.item} exPerDiv={selected.rates?.exaltPerDivine ?? null} />
          </div>
        ) : (
          <EmptyState
            icon={<MousePointerClick className="h-5 w-5" />}
            title="Flip plan"
            sentence="Pick a flip above or in your watchlist: what to buy, what to sell it for and its price chart open here."
          />
        )}
      </div>
      <SpreadTable selectedId={selected?.row.itemId} onSelect={selectItem} />
      {/* BUY now → SELL later loop: open positions mark-to-market until you close them */}
      <PositionsPanel />
      {/* logged from the flip plan's "log flip" — this is the read-only ledger */}
      <FlipLog />
    </>
  );
}
