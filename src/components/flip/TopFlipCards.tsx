"use client";

import { TrendingUp } from "lucide-react";
import { formatPriceDenom } from "../../core/treasury";
import type { CxSummary } from "../../lib/discoverContract";
import { feeText, heldText, heldWindow, paidText, windowText, type HeldWindow } from "../../lib/flipWording";
import { compact } from "../../lib/format";
import { topFlips } from "../../lib/topFlips";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { ItemArt } from "../ui/ItemArt";
import { InfoTip } from "../ui/Tooltip";
import { edgeTooltip, type RankGate } from "../FlipEdge";
import { edgeTone, TrendCell } from "../DiscoverColumns";
import type { Candidate } from "./flipTypes";

const TOP_COUNT = 3;

/** A card is a recommendation: the same rule as Home's flip card (lib/topFlips), top three. */
export const pickTopFlips = (rows: readonly Candidate[]): Candidate[] => topFlips(rows, TOP_COUNT);

/** The observed net edge (cards only ever hold exchange-observed rows; targets stay in the table). */
function Headline({ r, gate }: { r: Candidate; gate: RankGate | null }) {
  return (
    <span className={`shrink-0 text-xl font-bold tabular-nums ${edgeTone(r, r.edgePct)}`} title={edgeTooltip(r, gate)}>
      {r.edgePct >= 0 ? "+" : ""}
      {r.edgePct.toFixed(1)}%
    </span>
  );
}

const LIQUIDITY_TEXT: Record<Candidate["liquidityTier"], string> = {
  safe: "easy to buy and sell",
  risky: "slower to sell",
  thin: "hard to sell",
};

function flowText(r: Candidate): string {
  const flow = r.flowObserved ? ` · ${compact(r.slowerLegDivPerHour)} Div traded an hour` : "";
  return `${LIQUIDITY_TEXT[r.liquidityTier]}${flow}`;
}

interface CardProps {
  r: Candidate;
  gate: RankGate | null;
  /** The hour count in words; null when unknown. */
  held: string | null;
  selected: boolean;
  onPlan: (r: Candidate) => void;
}

function TopFlipCard({ r, gate, held, selected, onPlan }: CardProps) {
  return (
    <article className={`flex flex-col gap-3 rounded-lg border bg-neutral-900/60 p-3 ${selected ? "border-amber-400/60" : "border-line"}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2" title={`${r.item} · ${r.category}`}>
          <ItemArt src={r.icon} size={8} />
          <span className="min-w-0">
            <span className="block truncate font-medium text-neutral-100">{r.item}</span>
            <span className="block truncate text-xs text-neutral-400">{r.category}</span>
          </span>
        </span>
        <Headline r={r} gate={gate} />
      </div>
      <ul className="space-y-1 text-xs text-neutral-400">
        <li className="tabular-nums text-neutral-200">
          buy {formatPriceDenom(r.buyDisp)} → sell {formatPriceDenom(r.sellDisp)}
        </li>
        {held && <li>{held}</li>}
        <li>{flowText(r)}</li>
        <li className="flex items-center gap-1.5">
          price over 7 days <TrendCell r={r} />
        </li>
      </ul>
      <div className="mt-auto flex justify-end">
        <Button size="sm" onClick={() => onPlan(r)} aria-pressed={selected}>
          Plan this flip
        </Button>
      </div>
    </article>
  );
}

/** What earns a card its place, with the server's own limits when the exchange history is there. */
function cardsTip(gate: RankGate | null, w: HeldWindow | null, nowMs: number): string {
  const held = gate && w ? ` Each paid ${paidText(w)} in at least ${gate.minHeldHours} of the ${windowText(w, nowMs)},` : " Each";
  return `Up to three flips with the highest score.${held} trades enough to buy and sell, and its price has not dropped over 20% this week. The table below has every flip.`;
}

interface Props {
  rows: readonly Candidate[];
  cx: CxSummary | null;
  now: number;
  selectedId?: string;
  onPlan: (r: Candidate) => void;
}

/** The three best flips as cards above the All flips table (hybrid: pick here, compare below). */
export function TopFlipCards({ rows, cx, now, selectedId, onPlan }: Props) {
  const top = pickTopFlips(rows);
  const gate = cx?.rankGate ?? null;
  const w = heldWindow(cx);
  return (
    <section aria-labelledby="best-flips" className="space-y-2">
      <h3 id="best-flips" className="flex items-center gap-2 text-lg font-semibold text-neutral-100">
        Best flips now
        {/* narrower on a phone: the "i" sits mid-screen, so a full-width bubble would run off it */}
        <InfoTip tip={<span className="block max-md:w-[13rem]">{cardsTip(gate, w, now)}</span>} label="About Best flips now" align="start" />
        {/* once for all three, not on every card */}
        {top.length > 0 && <span className="text-xs font-normal text-neutral-400">{feeText(top.every((r) => r.feeComplete))}</span>}
      </h3>
      {top.length === 0 ? (
        <EmptyState icon={<TrendingUp className="h-5 w-5" />} sentence="No flip clears the safety bar right now — the full list is below." />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {top.map((r) => (
            <TopFlipCard key={r.itemId} r={r} gate={gate} held={heldText(r.persistence6, w, now)} selected={r.itemId === selectedId} onPlan={onPlan} />
          ))}
        </div>
      )}
    </section>
  );
}
