"use client";

import { clock, paidText, TARGET_LABEL, TARGET_MEANING } from "../lib/flipWording";
import { compact, fmtSmart } from "../lib/format";
import type { EdgeIssue, FlipEdgeInfo, PersistedNextHour, RankGate } from "../lib/discoverContract";

// The shapes come from the /api/discover contract; re-exported for the tables that render them.
export type { FlipEdgeInfo, PersistedNextHour, RankGate };

/** Every observed number here is an hour-old digest statistic, never a live order book. */
const VERIFY = "verify in-game before trading — hourly digest, not a live order book";

/** Why an item that trades on the exchange still has no computable edge. */
const ISSUE_TEXT: Record<EdgeIssue, string> = {
  thin: "a leg trades too little to quote",
  coarse: "prices sit on the exchange's N:1 ratio grid — the gap is quantisation, not an edge",
  "single-market": "only one currency market — no cross edge to measure",
  "fee-unknown": "item's own gold fee unknown and it is worth under an Exalt",
  implausible: "one of the 6 hours printed an edge above the plausibility cap — treated as a data artefact",
  sporadic: "fewer than 3 of the 6 hours had a valid edge — prints, not a market",
};

const pct = (n: number | null): string => (n == null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`);

function hours(h: number): string {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 48) return `${h.toFixed(h < 10 ? 1 : 0)}h`;
  return `${(h / 24).toFixed(0)}d`;
}

function feeLine(r: FlipEdgeInfo): string {
  const gold = r.feeGold == null ? "?" : `${compact(r.feeGold)} gold`;
  const div = r.feeDiv == null ? "" : ` ≈ ${fmtSmart(r.feeDiv)} Div`;
  return `fee/unit ${gold}${div}${r.feeComplete ? "" : " (this item's own fee unknown — only the currency leg counted)"}`;
}

function flowLines(r: FlipEdgeInfo): string[] {
  const unit = r.flowObserved ? "Div/h" : "Div/? (poe.ninja volume, time unit unverified)";
  const liquidity = `liquidity ${r.liquidityTier} · ${compact(r.slowerLegDivPerHour)} ${unit}`;
  const sell = r.timeToSellHint
    ? `~${hours(r.timeToSellHint.hours)} to clear ${r.timeToSellHint.sizeUnits} units at your share of flow${r.flowObserved ? "" : " (unit-uncertain)"}`
    : "time to clear: unknown";
  return [liquidity, sell];
}

function targetTooltip(r: FlipEdgeInfo): string {
  const why =
    r.cxIssue == null
      ? "no exchange market for this item"
      : `exchange edge not computable: ${ISSUE_TEXT[r.cxIssue]}${r.cxRawNetPct == null ? "" : ` (would read ${pct(r.cxRawNetPct)})`}`;
  return [`TARGET, not an edge seen on the market — ${why}`, `the % is ${TARGET_MEANING}`, "suggested prices = a preset distance from the current price", ...flowLines(r)].join("\n");
}

function notRankedLine(gate: RankGate | null): string {
  if (gate == null) return "NOT RANKED — held too few hours or too little flow on the slower leg";
  return `NOT RANKED — needs ${paidText(gate)} in ≥${gate.minHeldHours}/${gate.windowHours}h and ≥${gate.minSlowerDivPerHour} Div/h on the slower leg`;
}

/** Everything behind the number, for the hover tooltip — prose stays out of the table. */
export function edgeTooltip(r: FlipEdgeInfo, gate: RankGate | null): string {
  if (r.source === "estimated") return targetTooltip(r);
  const kind = r.edgeKind === "cross" ? "cross-market (buy in one currency, sell in another)" : "in-market band";
  const band = r.band ? `ratio extremes ${fmtSmart(r.band.lowDiv)}–${fmtSmart(r.band.highDiv)} Div (not fills)` : "no ratio extremes published";
  return [
    `GGG exchange · ${kind} · ${VERIFY}`,
    ...(r.ranked ? [] : [notRankedLine(gate)]),
    `net edge 6h median ${pct(r.edgePct)} (silent/invalid hours = 0) · newest hour ${pct(r.edgeLatestPct)} · 24h ${pct(r.edgeMedian24Pct)}`,
    `buy/sell shown = last valid hour${r.legsHour == null ? "" : ` (to ${clock(r.legsHour)})`}, not the median`,
    `${gate ? `paid ${paidText(gate)} in` : "held"} ${r.persistence6 ?? "—"}/6h · ${r.persistence24 ?? "—"}/24h`,
    band,
    feeLine(r),
    ...flowLines(r),
  ].join("\n");
}

function persistTone(p: number): string {
  if (p >= 4) return "border-good/40 text-good";
  if (p >= 2) return "border-amber-700/50 text-amber-300";
  return "border-neutral-700 text-neutral-500";
}

const CHIP = "rounded border px-1 text-xs";

/** Chip after an edge: hours of 6 it held (grey when unranked), "target" for suggested orders, "n/a" for artefacts. */
export function EdgeBadge({ row }: { row: FlipEdgeInfo }) {
  if (row.source === "estimated") {
    if (!row.ranked) return <span className={`${CHIP} border-bad/40 text-bad/80`}>n/a</span>;
    return <span className={`${CHIP} border-neutral-700 text-neutral-400`}>{TARGET_LABEL}</span>;
  }
  const p = row.persistence6 ?? 0;
  const tone = row.ranked ? persistTone(p) : "border-neutral-800 text-neutral-500";
  return <span className={`${CHIP} tabular-nums ${tone}`}>{p}/6h</span>;
}

/**
 * Sort tier for the Edge column: ranked observed edges first, then targets, then everything
 * kept out of ranking — so a fat unranked number can never sort to the top.
 */
export function edgeSortTier(row: FlipEdgeInfo): number {
  if (!row.ranked) return 0;
  return row.source === "cx" ? 2 : 1;
}

function persistedLine(p: PersistedNextHour | null): string {
  if (p == null || p.checked === 0) return "Outcome log: no published edge has been checked against its next hour yet.";
  const share = Math.round((100 * p.held) / p.checked);
  return `Published edges still showing in the next hour's digest: ${p.held}/${p.checked} (${share}%) over ${p.days}d — persistence of the edge, not proof that orders filled.`;
}

/**
 * Table-level provenance: observed exchange data when any row has it, "targets only" when
 * none does. `newestHour` is the digest's end-of-hour boundary (unix seconds).
 */
export function MarketSourceBadge({
  newestHour,
  ranked,
  observed,
  total,
  persisted,
}: {
  newestHour: number | null;
  ranked: number;
  observed: number;
  total: number;
  persisted: PersistedNextHour | null;
}) {
  if (newestHour == null || observed === 0) {
    return (
      <span
        className="rounded border border-amber-900/50 bg-amber-950/20 px-1.5 py-0.5 text-xs text-amber-300"
        title={`No exchange edge could be computed — every % here is a target: ${TARGET_MEANING}.`}
      >
        targets only
      </span>
    );
  }
  return (
    <span
      className="rounded border border-emerald-900/50 bg-emerald-950/20 px-1.5 py-0.5 text-xs text-emerald-300"
      title={`Edges from GGG's hourly exchange digest (volume-weighted fills), last closed hour to ${clock(newestHour)} — ${VERIFY}. ${ranked} ranked of ${observed} observed edges; ${total - observed} row(s) without a computable exchange edge are marked "${TARGET_LABEL}". ${persistedLine(persisted)}`}
    >
      Currency Exchange, hourly
    </span>
  );
}

/** Volume-bar colour by liquidity tier, so thin legs stand out without another column. */
export function liquidityBar(tier: FlipEdgeInfo["liquidityTier"]): string {
  return tier === "safe" ? "bg-emerald-500/60" : tier === "risky" ? "bg-amber-500/60" : "bg-neutral-500/60";
}
