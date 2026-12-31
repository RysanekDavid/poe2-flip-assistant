"use client";

import { useMemo, useState, type ReactNode } from "react";
import { compact, fmtDivOrEx } from "../../../lib/format";
import {
  changeOf,
  hasDayChanges,
  LIQUID_DIV_PER_HOUR,
  marketOverview,
  MOVER_DIV_PER_HOUR,
  OVERVIEW_WINDOWS,
  turnoverDivPerHour,
  type CategoryMove,
  type OverviewWindow,
} from "../../../lib/marketOverview";
import type { MarketPriceItem, MarketPricesResponse } from "../../../lib/marketPricesContract";
import { ItemArt } from "../../ui/ItemArt";
import { InfoTip } from "../../ui/Tooltip";
import { MarketTiles } from "./MarketTiles";
import { FilterChip } from "./pricesBits";
import { changeTone, fmtChange } from "./pricesView";

const WINDOW_LABEL: Record<OverviewWindow, string> = { "24h": "24 hours", "7d": "7 days" };

const ESTIMATE_NOTE = "~ = estimated from poe.ninja volume where the exchange has no fresh data.";

function WindowSwitch({ window, dayReady, onPick }: { window: OverviewWindow; dayReady: boolean; onPick: (w: OverviewWindow) => void }) {
  return (
    <div role="group" aria-label="Compare prices with" className="flex items-center gap-1.5">
      {OVERVIEW_WINDOWS.filter((w) => w !== "24h" || dayReady).map((w) => (
        <FilterChip key={w} on={window === w} onClick={() => onPick(w)} title={`Compare today's prices with ${WINDOW_LABEL[w]} ago`}>
          {WINDOW_LABEL[w]}
        </FilterChip>
      ))}
    </div>
  );
}

interface ListProps {
  title: string;
  tip: string;
  items: readonly MarketPriceItem[];
  empty: string;
  exPerDiv: number;
  onOpen: (item: MarketPriceItem) => void;
  /** The number the list is about, on the right of each row. */
  figure: (item: MarketPriceItem) => ReactNode;
}

function ItemList({ title, tip, items, empty, exPerDiv, onOpen, figure }: ListProps) {
  return (
    <section className="min-w-0 rounded-lg border border-line bg-surface/60 p-3">
      <h3 className="mb-1 flex items-center gap-1.5 px-1 text-base font-semibold text-neutral-100">
        {title}
        <InfoTip tip={tip} label={`About ${title}`} />
      </h3>
      {items.length === 0 && <p className="px-1 py-2 text-sm text-neutral-400">{empty}</p>}
      <ul>
        {items.map((item) => (
          <li key={item.itemId}>
            <button
              type="button"
              onClick={() => onOpen(item)}
              title={`Open ${item.name} with its price chart`}
              className="flex w-full items-center gap-2 rounded-md px-1 py-1.5 text-left hover:bg-neutral-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <ItemArt src={item.icon} size={8} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-sm text-neutral-100">{item.name}</span>
                <span className="block text-xs tabular-nums text-neutral-400">{item.valueDiv === null ? "—" : fmtDivOrEx(item.valueDiv, exPerDiv)}</span>
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{figure(item)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CategoryGrid({ moves, window, onPick }: { moves: readonly CategoryMove[]; window: OverviewWindow; onPick: (slug: string) => void }) {
  return (
    <section className="rounded-lg border border-line bg-surface/60 p-3">
      <h3 className="mb-2 flex items-center gap-1.5 px-1 text-base font-semibold text-neutral-100">
        By category
        <InfoTip
          tip={`The middle change over ${WINDOW_LABEL[window]} among the category's items that trade for at least ${LIQUID_DIV_PER_HOUR} div an hour. The second number is what the whole category trades for in an hour. ${ESTIMATE_NOTE}`}
          label="About By category"
        />
      </h3>
      <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {moves.map(({ category, change, turnover, estimated }) => (
          <li key={category.slug}>
            <button
              type="button"
              onClick={() => onPick(category.slug)}
              className="flex w-full items-center gap-2 rounded-md border border-line px-2 py-1.5 text-left hover:border-neutral-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
            >
              <ItemArt src={category.icon} size={6} />
              <span className="min-w-0 flex-1 truncate text-sm text-neutral-200">{category.label}</span>
              <span className="text-xs tabular-nums text-neutral-500">{estimated && "~"}{compact(turnover)} div/h</span>
              <span className={`min-w-12 text-right text-sm font-semibold tabular-nums ${changeTone(change)}`}>{change === null ? "—" : fmtChange(change)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface PaneProps {
  data: MarketPricesResponse;
  onOpen: (item: MarketPriceItem) => void;
  onPickCategory: (slug: string) => void;
}

/** Trade › Prices › Overview: what the market is doing, before any table. */
export function MarketOverviewPane({ data, onOpen, onPickCategory }: PaneProps) {
  const dayReady = hasDayChanges(data);
  const [picked, setPicked] = useState<OverviewWindow>("24h");
  const window = dayReady ? picked : "7d";
  const view = useMemo(() => marketOverview(data, window), [data, window]);
  const shared = { exPerDiv: data.rates?.exPerDiv ?? 0, onOpen };
  const moverTip = `Price in Divine now against ${WINDOW_LABEL[window]} ago. Only items that trade for at least ${MOVER_DIV_PER_HOUR} div an hour, so one odd sale cannot get in.`;
  const change = (item: MarketPriceItem): ReactNode => {
    const pct = changeOf(item, window);
    return <span className={changeTone(pct)}>{pct === null ? "—" : fmtChange(pct)}</span>;
  };
  return (
    <div className="grid min-w-0 content-start gap-3">
      <MarketTiles tiles={view.tiles} />
      <WindowSwitch window={window} dayReady={dayReady} onPick={setPicked} />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <ItemList title="Rising" tip={moverTip} items={view.risers} empty="Nothing that trades well has risen." figure={change} {...shared} />
        <ItemList title="Falling" tip={moverTip} items={view.fallers} empty="Nothing that trades well has fallen." figure={change} {...shared} />
        <ItemList
          title="Most traded"
          tip={"How much of it changes hands on the Currency Exchange in an hour, in Divine. Divine, Exalted and Chaos themselves are left out. " + ESTIMATE_NOTE}
          items={view.traded}
          empty="No trade volume yet."
          figure={(i) => <span className="text-neutral-200">{i.volumeSource === "ninja" ? "~" : ""}{compact(turnoverDivPerHour(i) ?? 0)} div/h</span>}
          {...shared}
        />
      </div>
      <CategoryGrid moves={view.categories} window={window} onPick={onPickCategory} />
    </div>
  );
}
