"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { assertOk, describeError, warnOnFailure } from "../../lib/clientWarn";
import { OVERVIEW_SLUG } from "../../lib/economyCategories";
import { changeOf, type OverviewWindow } from "../../lib/marketOverview";
import type { MarketPriceItem } from "../../lib/marketPricesContract";
import { marketTodaySchema, type MarketToday } from "../../lib/marketTodayContract";
import { useVisiblePoll } from "../../lib/useVisiblePoll";
import { MarketTiles } from "../market/prices/MarketTiles";
import { changeTone, fmtChange } from "../market/prices/pricesView";
import { tabRouteHref } from "../shell/tabRegistry";
import { ItemArt } from "../ui/ItemArt";

const ROUTE = "/api/market/overview";
const POLL_MS = 15 * 60_000;
/** Per direction: Home is a glance, the whole list is one click away. */
const SHOWN = 4;

const ECONOMY_HREF = tabRouteHref({ tab: "economy", tool: null });
const overviewHref = `${ECONOMY_HREF}&cat=${OVERVIEW_SLUG}`;
const itemHref = (item: MarketPriceItem): string => `${overviewHref}&q=${encodeURIComponent(item.name)}`;

function useMarketToday() {
  const [data, setData] = useState<MarketToday | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fetch(ROUTE, { cache: "no-store" })
      .then(async (r) => {
        setData(marketTodaySchema.parse(await assertOk(r, ROUTE).json()));
        setError(null);
      })
      .catch((e: unknown) => {
        warnOnFailure("[home] market today")(e);
        setError(describeError(e));
      });
  }, []);
  useVisiblePoll(load, POLL_MS);
  return { data, error };
}

function Movers({ label, items, window }: { label: string; items: readonly MarketPriceItem[]; window: OverviewWindow }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-14 text-sm text-neutral-400 max-md:basis-full">{label}</span>
      {items.slice(0, SHOWN).map((item) => {
        const pct = changeOf(item, window);
        return (
          <Link
            key={item.itemId}
            href={itemHref(item)}
            prefetch={false}
            className="inline-flex items-center gap-2 rounded-md border border-line bg-surface/60 py-1 pl-1.5 pr-2.5 text-sm text-neutral-200 hover:border-neutral-600"
          >
            <ItemArt src={item.icon} size={6} />
            {item.name}
            {pct !== null && <span className={`font-semibold tabular-nums ${changeTone(pct)}`}>{fmtChange(pct)}</span>}
          </Link>
        );
      })}
    </div>
  );
}

/** Home's glance at the economy: the three rates and today's biggest moves, each a link into Economy. */
export function MarketTodayStrip() {
  const { data, error } = useMarketToday();
  if (data === null) {
    return error === null ? <div aria-hidden className="h-40 animate-pulse rounded-lg bg-neutral-900/40" /> : <p role="alert" className="text-sm text-amber-300">Market overview did not load: {error}</p>;
  }
  return (
    <section aria-labelledby="market-today" className="grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="market-today" className="text-lg font-semibold text-neutral-100">
          Market {data.window === "24h" ? "today" : "this week"}
        </h3>
        <Link href={overviewHref} prefetch={false} className="text-sm text-info hover:underline">
          Open Economy →
        </Link>
      </div>
      {error !== null && <p role="alert" className="text-sm text-amber-300">Could not refresh, these numbers may be old: {error}</p>}
      <MarketTiles tiles={data.tiles} />
      <Movers label="Rising" items={data.risers} window={data.window} />
      <Movers label="Falling" items={data.fallers} window={data.window} />
    </section>
  );
}
