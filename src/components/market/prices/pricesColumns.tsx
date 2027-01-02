"use client";

import { ExternalLink, Eye } from "lucide-react";
import { CURRENCY_ART } from "../../../lib/currencyArt";
import { compact, fmtSmart } from "../../../lib/format";
import { turnoverDivPerHour } from "../../../lib/marketOverview";
import type { MarketPriceItem } from "../../../lib/marketPricesContract";
import { timestampAgeMs } from "../../../lib/sqliteTime";
import { tradeSearchUrl } from "../../../lib/tradeLink";
import { trendLine } from "../../../lib/trendLine";
import { detailRowId, type Column } from "../../ui/DataTable";
import { ItemArt } from "../../ui/ItemArt";
import { Sparkline } from "../../ui/Sparkline";
import { fmtAgeMin } from "../../ui/StaleBadge";
import { changeTone, fmtChange, THIN_DIV_PER_HOUR } from "./pricesView";
import { GameImg } from "../../ui/GameImg";

export const PRICES_DETAIL_PREFIX = "prices-detail";

export interface PricesColumnCtx {
  league: string;
  exPerDiv: number | null;
  /** Unix seconds of the exchange hour behind every cx field. */
  cxHour: number | null;
  watched: ReadonlySet<string>;
  expandedKey: string | undefined;
  onToggle: (item: MarketPriceItem) => void;
  onWatch: (item: MarketPriceItem) => void;
  /** While a search spans every category, each row names its own. */
  categoryLabel: ((type: string) => string) | null;
}

const ageOf = (stamp: string): string => `${fmtAgeMin(timestampAgeMs(stamp) / 60_000)} old`;

/** The name is the row's keyboard target: the row itself holds the watch and trade controls. */
function ItemCell({ item, ctx }: { item: MarketPriceItem; ctx: PricesColumnCtx }) {
  const open = ctx.expandedKey === item.itemId;
  return (
    <span className="flex min-w-[10rem] items-center gap-2">
      <ItemArt src={item.icon} size={8} />
      <span className="min-w-0">
        <button
          type="button"
          onClick={() => ctx.onToggle(item)}
          aria-expanded={open}
          aria-controls={open ? detailRowId(PRICES_DETAIL_PREFIX, item.itemId) : undefined}
          className="rounded text-left text-sm text-neutral-100 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          {item.name}
        </button>
        {ctx.categoryLabel && <span className="block text-xs text-neutral-500">{ctx.categoryLabel(item.railCategory)}</span>}
      </span>
    </span>
  );
}

function valueTip(item: MarketPriceItem): string {
  const parts = [`poe.ninja · ${ageOf(item.valueAt)}`];
  if (item.cxMidDiv !== null) parts.push(`Currency Exchange mid ${fmtSmart(item.cxMidDiv)} div`);
  if (item.cxBand !== null) parts.push(`band ${fmtSmart(item.cxBand.low)}–${fmtSmart(item.cxBand.high)} div`);
  return parts.join(" · ");
}

const fmtAmount = (n: number): string => (n >= 10_000 ? compact(n) : fmtSmart(n));

function ValueCell({ item, exPerDiv }: { item: MarketPriceItem; exPerDiv: number | null }) {
  if (item.valueDiv === null) {
    return (
      <span className="text-sm text-neutral-500" title={`unpriced · poe.ninja lists it without a value · ${ageOf(item.valueAt)}`}>
        —
      </span>
    );
  }
  const ex = exPerDiv === null ? null : item.valueDiv * exPerDiv;
  return (
    <span className="inline-flex flex-col items-end leading-tight" title={valueTip(item)}>
      <span className="inline-flex items-center gap-1 text-sm tabular-nums text-neutral-100">
        {fmtAmount(item.valueDiv)}
        <GameImg src={CURRENCY_ART.div} alt="div" className="h-4 w-4 object-contain" />
      </span>
      {ex !== null && (
        <span className="inline-flex items-center gap-1 text-xs tabular-nums text-neutral-400">
          {fmtAmount(ex)}
          <GameImg src={CURRENCY_ART.ex} alt="ex" className="h-3.5 w-3.5 object-contain" />
        </span>
      )}
    </span>
  );
}

/** Divine is the unit every other change is measured in, so its own only makes sense in Chaos. */
const isYardstick = (item: MarketPriceItem): boolean => item.itemId === "divine";

function DayCell({ item }: { item: MarketPriceItem }) {
  if (isYardstick(item)) return <span className="text-sm text-neutral-500" title="Prices are measured in Divine, so it cannot move against itself">—</span>;
  const tip = item.change24h === null ? "No stored price from a day ago yet" : "Price in Divine against a day earlier";
  return (
    <span className={`whitespace-nowrap text-sm tabular-nums ${changeTone(item.change24h)}`} title={tip}>
      {item.change24h === null ? "—" : fmtChange(item.change24h)}
    </span>
  );
}

function TrendCell({ item }: { item: MarketPriceItem }) {
  const unit = isYardstick(item) ? "in Chaos Orbs" : "in Divine";
  const tip = item.trendAt === null ? "poe.ninja sent no 7-day trend" : `poe.ninja 7-day change ${unit} · ${ageOf(item.trendAt)}`;
  return (
    <span className="inline-flex items-center justify-end gap-2" title={tip}>
      {item.spark7d && <Sparkline data={trendLine(item.spark7d)} width={72} height={20} className="max-sm:hidden" />}
      <span className={`min-w-12 whitespace-nowrap text-right text-sm tabular-nums ${changeTone(item.change7d)}`}>{item.change7d === null ? "—" : fmtChange(item.change7d)}</span>
      {isYardstick(item) && <GameImg src={CURRENCY_ART.chaos} alt="in Chaos Orbs" className="-ml-1 h-3.5 w-3.5 object-contain" />}
    </span>
  );
}

function volumeTip(item: MarketPriceItem, cxHour: number | null): string {
  if (item.volumePerHour === null || item.volumeSource === null) return "no volume data";
  const thin = (turnoverDivPerHour(item) ?? 0) < THIN_DIV_PER_HOUR ? "thin market · " : "";
  if (item.volumeSource === "cx") {
    const age = cxHour === null ? "" : ` · ${fmtAgeMin((Date.now() - cxHour * 1000) / 60_000)} old`;
    return `${thin}Currency Exchange: mean units/hour over the last 6h${age}`;
  }
  return `${thin}poe.ninja volume ÷ value — estimated, unit unverified · ${ageOf(item.valueAt)}`;
}

const fmtFlow = (n: number): string => (n < 10 ? n.toLocaleString("en", { maximumFractionDigits: n < 1 ? 2 : 1 }) : compact(n));

function VolumeCell({ item, cxHour }: { item: MarketPriceItem; cxHour: number | null }) {
  const units = item.volumePerHour;
  const worth = turnoverDivPerHour(item);
  if (units === null) return <span className="text-sm text-neutral-500" title={volumeTip(item, cxHour)}>—</span>;
  const about = item.volumeSource === "ninja" ? "~" : "";
  const tone = worth === null || worth < THIN_DIV_PER_HOUR ? "text-neutral-500" : "text-neutral-200";
  return (
    <span className="inline-flex flex-col items-end leading-tight tabular-nums" title={volumeTip(item, cxHour)}>
      <span className={`inline-flex items-center gap-1 text-sm ${tone}`}>
        {worth === null ? "—" : `${about}${fmtFlow(worth)}`}
        {worth !== null && <GameImg src={CURRENCY_ART.div} alt="div" className="h-4 w-4 object-contain" />}
      </span>
      <span className="text-xs text-neutral-500">
        {about}
        {fmtFlow(units)} pcs
      </span>
    </span>
  );
}

function ActionsCell({ item, ctx }: { item: MarketPriceItem; ctx: PricesColumnCtx }) {
  const watching = ctx.watched.has(item.itemId);
  const watchLabel = watching ? `Stop watching ${item.name}` : `Watch ${item.name} (alerts + Flips watchlist)`;
  return (
    <span className="inline-flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={() => ctx.onWatch(item)}
        aria-pressed={watching}
        aria-label={watchLabel}
        title={watchLabel}
        className={`inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-neutral-800 ${watching ? "text-amber-300" : "text-neutral-500 hover:text-neutral-200"}`}
      >
        <Eye aria-hidden className="h-4 w-4" />
      </button>
      <a
        href={tradeSearchUrl(ctx.league, { type: item.name })}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Search ${item.name} on the trade site`}
        title="Search on the trade site"
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sky-300 hover:bg-neutral-800 hover:text-sky-200"
      >
        <ExternalLink aria-hidden className="h-4 w-4" />
      </a>
    </span>
  );
}

export function pricesColumns(ctx: PricesColumnCtx): Column<MarketPriceItem>[] {
  return [
    { key: "name", header: "Item", sortable: true, wrap: true, cell: (r) => <ItemCell item={r} ctx={ctx} /> },
    {
      key: "value",
      header: "Value",
      align: "right",
      sortable: true,
      tip: "poe.ninja exchange value in Divine, Exalted under it. Hover a value for its source and age, and the Currency Exchange mid when the exchange has a market.",
      cell: (r) => <ValueCell item={r} exPerDiv={ctx.exPerDiv} />,
    },
    { key: "day", header: "24 h", align: "right", sortable: true, tip: "Price in Divine against a day earlier, from our own stored prices", cell: (r) => <DayCell item={r} /> },
    { key: "change", header: "7 days", align: "right", sortable: true, tip: "poe.ninja 7-day price change", cell: (r) => <TrendCell item={r} /> },
    {
      key: "volume",
      header: "Traded / h",
      align: "right",
      sortable: true,
      tip: "How much changes hands on the Currency Exchange in an hour (6h mean): worth in Divine, pieces under it. ~ = estimated from poe.ninja volume where the exchange has no data.",
      cell: (r) => <VolumeCell item={r} cxHour={ctx.cxHour} />,
    },
    { key: "actions", header: "", align: "right", width: "5rem", cell: (r) => <ActionsCell item={r} ctx={ctx} /> },
  ];
}
