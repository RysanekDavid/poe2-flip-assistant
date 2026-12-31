"use client";

import { Check, Plus, X } from "lucide-react";
import { ratioNote, TARGET_LABEL, TARGET_MEANING, windowText, type HeldWindow } from "../lib/flipWording";
import { compact } from "../lib/format";
import { trendLine } from "../lib/trendLine";
import { formatPriceDenom } from "../core/treasury";
import { worthTone } from "../lib/tableStyle";
import { FlameIcon, ArrowDownIcon } from "./ui/icons";
import { ItemArt } from "./ui/ItemArt";
import { Sparkline } from "./ui/Sparkline";
import type { Column } from "./ui/DataTable";
import { edgeTooltip, liquidityBar, type RankGate } from "./FlipEdge";
import type { Candidate } from "./flip/flipTypes";

function ItemCell({ r, gate }: { r: Candidate; gate: RankGate | null }) {
  return (
    <span className="inline-flex max-w-[16rem] items-center gap-2">
      <ItemArt src={r.icon} size={6} />
      <span className="grid min-w-0 max-md:min-w-[9rem]">
        <span className="font-medium text-neutral-100 max-md:whitespace-normal md:truncate" title={`${r.item} · ${r.category}`}>{r.item}</span>
        {/* a phone shows the first column only: the number that decides a flip goes under the name */}
        <span aria-hidden className="md:hidden">
          <EdgeValue r={r} gate={gate} />
        </span>
      </span>
      {r.risk === "PUMP" && (
        <span className="text-warn" title="spiked >100% 7d — wide spreads, risky to hold">
          <FlameIcon />
        </span>
      )}
      {r.risk === "DECLINE" && (
        <span className="text-bad" title="down >20% 7d">
          <ArrowDownIcon />
        </span>
      )}
    </span>
  );
}

/** Only a RANKED observed edge earns a colour; a target reads grey. */
export function edgeTone(r: Candidate, pct: number): string {
  if (r.source !== "cx" || !r.ranked) return "text-neutral-400";
  return pct >= 10 ? "text-good" : pct >= 3 ? "text-warn" : pct > 0 ? "text-neutral-200" : "text-bad";
}

/** A suggested order's margin is marked "target" so it never reads as an edge seen on the market. */
function EdgeValue({ r, gate }: { r: Candidate; gate: RankGate | null }) {
  const observed = r.source === "cx";
  const tone = edgeTone(r, r.edgePct);
  return (
    <span className={`font-semibold tabular-nums ${tone}`} title={edgeTooltip(r, gate)}>
      {!observed && <span className="mr-1 text-xs font-normal">{TARGET_LABEL}</span>}
      {r.edgePct >= 0 ? "+" : ""}
      {r.edgePct.toFixed(1)}%
    </span>
  );
}

export function TrendCell({ r }: { r: Candidate }) {
  const tone = r.change7d == null ? "text-neutral-500" : r.change7d >= 0 ? "text-good" : "text-bad";
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      {r.spark && <Sparkline data={trendLine(r.spark)} />}
      <span className={`w-11 text-right tabular-nums ${tone}`}>
        {r.change7d == null ? "—" : `${r.change7d >= 0 ? "+" : ""}${r.change7d.toFixed(0)}%`}
      </span>
    </span>
  );
}

/** Divine an hour: the flip's slower side where the exchange shows it, else poe.ninja's volume. */
export const flowDiv = (r: Candidate): number => (r.flowObserved ? r.slowerLegDivPerHour : r.volume);

function VolumeCell({ r, maxVol }: { r: Candidate; maxVol: number }) {
  const width = maxVol > 0 ? (Math.log10(flowDiv(r) + 1) / Math.log10(maxVol + 1)) * 100 : 0;
  const flow = `${compact(r.slowerLegDivPerHour)} ${r.flowObserved ? "Div/h" : "(ninja, unverified)"}`;
  return (
    <span className="inline-flex flex-col items-end gap-0.5" title={`poe.ninja volume ${compact(r.volume)} · traded ${flow} · liquidity ${r.liquidityTier}`}>
      <span className="tabular-nums text-neutral-300">
        {!r.flowObserved && "~"}
        {compact(flowDiv(r))} div
      </span>
      <span className="h-0.5 w-12 overflow-hidden rounded bg-neutral-800">
        <span className={`block h-full rounded ${liquidityBar(r.liquidityTier)}`} style={{ width: `${width}%` }} />
      </span>
    </span>
  );
}

function WatchButton({ r, watched, onWatch, onUnwatch }: { r: Candidate; watched: boolean; onWatch: (r: Candidate) => void; onUnwatch: (r: Candidate) => void }) {
  if (watched) {
    return (
      <button
        type="button"
        onClick={() => onUnwatch(r)}
        aria-label={`stop watching ${r.item}`}
        className="group inline-flex h-7 items-center gap-1 rounded-md border border-good/40 px-2 text-xs text-good hover:border-bad/60 hover:text-bad"
      >
        <Check aria-hidden className="h-3.5 w-3.5 group-hover:hidden" />
        <X aria-hidden className="hidden h-3.5 w-3.5 group-hover:inline" />
        watching
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onWatch(r)}
      aria-label={`watch ${r.item}`}
      className="inline-flex h-7 items-center gap-1 rounded-md border border-neutral-700 px-2 text-xs text-neutral-300 hover:border-amber-400/60 hover:text-amber-300"
    >
      <Plus aria-hidden className="h-3.5 w-3.5" /> watch
    </button>
  );
}

export interface DiscoverColumnCtx {
  watched: ReadonlySet<string>;
  gate: RankGate | null;
  /** The hours the edges are a median of; null without exchange history. */
  window: HeldWindow | null;
  now: number;
  maxVol: number;
  onWatch: (r: Candidate) => void;
  onUnwatch: (r: Candidate) => void;
}

/** Behind the Edge header: what the % is, which hours it covers and what it leaves out. */
function edgeTip({ window, now }: Pick<DiscoverColumnCtx, "window" | "now">): string {
  const median = window ? `: the median of the ${windowText(window, now)} on the Currency Exchange` : "";
  return (
    `how much more the sale brings than the purchase costs${median}. Gold fees of the currencies are counted; an item's own gold fee is left out when we do not know it. ` +
    `${TARGET_LABEL} = ${TARGET_MEANING}. Hover a value for fees and time to sell`
  );
}

/** The All flips columns. Mid, Osc and Div/day live in the flip plan, not here. */
export function discoverColumns(ctx: DiscoverColumnCtx): Column<Candidate>[] {
  return [
    { key: "item", header: "Item", sortable: true, cell: (r) => <ItemCell r={r} gate={ctx.gate} /> },
    {
      key: "legs",
      header: "Buy → Sell",
      tip: "the two legs of the flip, priced per item: buy in one currency, sell in another. Exchange rows show the average price of the newest hour's trades; rows marked target show suggested orders, a preset distance from the current price",
      align: "right",
      cell: (r) => (
        <span className="tabular-nums text-neutral-200" title={ratioNote(r) ?? undefined}>
          {/* two lines on a phone: one line is wider than the room beside the item name */}
          <span className="whitespace-nowrap max-md:block">{formatPriceDenom(r.buyDisp)} →</span>{" "}
          <span className="whitespace-nowrap max-md:block">{formatPriceDenom(r.sellDisp)}</span>
        </span>
      ),
    },
    {
      key: "edgePct",
      header: "Edge",
      tip: edgeTip(ctx),
      align: "right",
      sortable: true,
      cell: (r) => <EdgeValue r={r} gate={ctx.gate} />,
    },
    { key: "change7d", header: "7d", tip: "7-day price trend (poe.ninja)", align: "right", sortable: true, cell: (r) => <TrendCell r={r} /> },
    { key: "volume", header: "Traded / h", tip: "Divine traded in an hour on the flip's slower side, which limits how much you can move. ~ = poe.ninja volume where the exchange does not show it; the bar is liquidity (green safe · amber risky · grey thin)", align: "right", sortable: true, cell: (r) => <VolumeCell r={r} maxVol={ctx.maxVol} /> },
    {
      key: "worthScore",
      header: "Score",
      tip: "0–100: 45% edge + 40% liquidity + 15% oscillation, scaled by hours the edge held (of 6). Targets score half; pump/decline ×0.75",
      align: "right",
      sortable: true,
      cell: (r) => <span className={`text-base font-bold tabular-nums ${worthTone(r.worthScore)}`}>{r.worthScore}</span>,
    },
    {
      key: "watch",
      header: "Watch",
      align: "center",
      cell: (r) => <WatchButton r={r} watched={ctx.watched.has(r.itemId)} onWatch={ctx.onWatch} onUnwatch={ctx.onUnwatch} />,
    },
  ];
}

/** The one note about targets and markers, behind the page header's ⓘ. */
export function TopFlipsLegend() {
  return (
    <span className="block space-y-1">
      <span className="block">
        <b>Edge</b> = how much more the sale brings than the purchase costs. Gold fees of the currencies are counted; an
        item&apos;s own gold fee is left out when we do not know it. Edges come from GGG&apos;s hourly exchange digest — verify in-game before trading, it is not a live order book.
      </span>
      <span className="block">
        Rows marked <b>{TARGET_LABEL}</b> have no usable exchange edge. Their % is {TARGET_MEANING}; those prices sit a preset distance from the
        current price, so many rows show the same %. They score half.
      </span>
      <span className="block">Flame = spiking (risky to hold) · down arrow = falling &gt;20% in 7d. Mid, Osc and Div/day are in the flip plan.</span>
      <span className="block">
        <b>Ange</b> = the Currency Exchange NPC in town — you place a flip&apos;s buy and sell orders with her.
      </span>
    </span>
  );
}
