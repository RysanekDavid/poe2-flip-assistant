"use client";

import { useEffect, useState } from "react";
import { cxRoutesResponseSchema, type CxRouteRow, type CxRoutesResponse } from "../lib/cxRoutesContract";
import { FEE_NOT_COUNTED, feeText, heldText, paidText, roundTripTip, type HeldWindow } from "../lib/flipWording";
import { compact } from "../lib/format";
import { InfoTip } from "./ui/Tooltip";

const SHORT: Record<CxRouteRow["from"], string> = { DIVINE: "Div", EXALT: "Ex", CHAOS: "Ch" };

const MAX_SHOWN = 6;

function routeTitle(r: CxRouteRow, w: HeldWindow): string {
  const cap = `${compact(r.capDivPerHour)} Div/h (${compact(r.capUnitsPerHour)} units/h)`;
  return [
    `${SHORT[r.from]} → ${r.item} → ${SHORT[r.to]} → ${SHORT[r.from]} (closing conversion included)`,
    `median of the ${w.windowHours} hours ${r.edgePct.toFixed(1)}% · newest hour ${r.latestPct == null ? "—" : `${r.latestPct.toFixed(1)}%`}`,
    `${heldText(r.held6, w, Date.now())} · slowest leg ${cap}`,
    feeText(r.feeComplete),
    "verify in-game before trading — hourly digest, not a live order book",
  ].join("\n");
}

function RouteChip({ r, w, onSelect }: { r: CxRouteRow; w: HeldWindow; onSelect?: Props["onSelect"] }) {
  return (
    <button
      title={routeTitle(r, w)}
      onClick={() => r.itemId != null && onSelect?.({ id: r.itemId, name: r.item })}
      className="inline-flex items-center gap-1 rounded-md border border-emerald-900/50 bg-emerald-950/20 px-2 py-1 text-xs text-neutral-300 hover:border-good/60"
    >
      <span className="text-neutral-500">{SHORT[r.from]}</span>→
      {r.icon && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={r.icon} alt="" className="h-4 w-4 object-contain" loading="lazy" />
      )}
      <span className="max-w-[9rem] truncate">{r.item}</span>→<span className="text-neutral-500">{SHORT[r.to]}</span>
      <span className="font-semibold tabular-nums text-good">+{r.edgePct.toFixed(1)}%</span>
      <span className="tabular-nums text-neutral-500">
        {r.held6}/{w.windowHours}h
      </span>
    </button>
  );
}

interface Props {
  onSelect?: (item: { id: string; name: string }) => void;
}

/**
 * Closed exchange loops that paid in most hours of the window. Renders nothing when there are
 * none — an empty strip is noise.
 */
export function CxRoutesStrip({ onSelect }: Props) {
  const [data, setData] = useState<CxRoutesResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const load = () =>
      fetch(`/api/cx/routes?limit=${MAX_SHOWN}`)
        .then(async (res) => {
          if (!res.ok) throw new Error(`routes failed (${res.status})`);
          setData(cxRoutesResponseSchema.parse(await res.json()));
          setErr(null);
        })
        .catch((e: unknown) => setErr(String(e)));
    void load();
    const id = setInterval(load, 5 * 60_000);
    return () => clearInterval(id);
  }, []);

  if (err) return <p className="mb-2 text-xs text-bad">{err}</p>;
  if (data === null || data.newestHour === null || data.routes.length === 0) return null;
  const w: HeldWindow = { minEdgePct: data.minEdgePct, windowHours: data.windowHours, newestHour: data.newestHour };
  const feesComplete = data.routes.every((r) => r.feeComplete);
  const label = `Round trips that paid ${paidText(w)}`;
  return (
    <div role="group" aria-label={label} className="mb-3 flex flex-wrap items-center gap-1.5">
      <span className="mr-1 inline-flex items-center gap-1 text-xs text-neutral-400">
        <span>
          {label}
          {!feesComplete && ` · ${FEE_NOT_COUNTED}`}
        </span>
        <InfoTip tip={roundTripTip(w, Date.now(), feesComplete)} label="About round trips" align="end" />
      </span>
      {data.routes.map((r) => (
        <RouteChip key={`${r.item}|${r.from}|${r.to}`} r={r} w={w} onSelect={onSelect} />
      ))}
    </div>
  );
}
