"use client";

import type { ReactNode } from "react";
import { compact, fmtDivOrEx, fmtDivOrExRange } from "../../../lib/format";
import { turnoverDivPerHour } from "../../../lib/marketOverview";
import type { MarketPriceItem } from "../../../lib/marketPricesContract";
import { PriceChart } from "../../PriceChart";

function Stat({ label, tip, children }: { label: string; tip: string; children: ReactNode }) {
  return (
    <div className="min-w-0" title={tip}>
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="text-base tabular-nums text-neutral-100">{children}</p>
    </div>
  );
}

/** What a whole order is worth: one piece of a cheap item says little, a full stack says it. */
const BULK = 100;

/** The open row: only what the row itself does not say, then the price chart. */
export function PriceDetail({ item, exPerDiv }: { item: MarketPriceItem; exPerDiv: number | null }) {
  const band = item.cxBand;
  const worth = turnoverDivPerHour(item);
  const rate = exPerDiv ?? 0;
  return (
    <div className="grid gap-3 py-2">
      <div className="grid gap-2 rounded-md border border-line bg-neutral-900/40 px-3 py-2 sm:grid-cols-3 sm:gap-4">
        <Stat label="Exchange prices, last hour" tip="The lowest and highest ratio on the Currency Exchange in the last hour it traded, not a live quote; — = the exchange has no fresh market for it">
          {band === null ? <span className="text-neutral-500">—</span> : fmtDivOrExRange(band.low, band.high, rate)}
        </Stat>
        <Stat label={`${BULK} pieces`} tip={`What ${BULK} pieces are worth at poe.ninja's price of one`}>
          {item.valueDiv === null ? <span className="text-neutral-500">unpriced</span> : fmtDivOrEx(item.valueDiv * BULK, rate)}
        </Stat>
        <Stat label="Sold in an hour" tip="Pieces that change hands on the Currency Exchange in an hour, and what they are worth. ~ = estimated from poe.ninja volume where the exchange has no fresh data">
          {item.volumePerHour === null ? <span className="text-neutral-500">—</span> : `${item.volumeSource === "ninja" ? "~" : ""}${compact(item.volumePerHour)} pcs${worth === null ? "" : ` · ${compact(worth)} div`}`}
        </Stat>
      </div>
      <PriceChart itemId={item.itemId} itemName={item.name} exPerDiv={exPerDiv} />
    </div>
  );
}
