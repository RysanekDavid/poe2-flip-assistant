"use client";

import { RefreshCw } from "lucide-react";
import { parseSqliteTimestamp } from "../../../lib/sqliteTime";
import { Button } from "../../ui/Button";
import { ProvenanceChip } from "../../ui/ProvenanceChip";
import { fmtAgeMin } from "../../ui/StaleBadge";
import { InfoTip } from "../../ui/Tooltip";
import { draftNote } from "./strategyCards";
import type { StrategiesResponse, StrategyView } from "../../../lib/strategiesContract";

const STALE_MIN = 180;

interface Props {
  data: Pick<StrategiesResponse, "pricesFetchedAt" | "computedLeague" | "exPerDiv">;
  shown: ReadonlyArray<Pick<StrategyView, "status">>;
  /** "16 strategies", "4 of 16 strategies". */
  count: string;
  plural: string;
  onRefresh: () => void;
}

/**
 * The quiet line above a board: how many cards, with their origin behind the "i". The price source
 * comes out as a chip only when the prices are old, because only then should it change what you do.
 */
export function BoardMeta({ data, shown, count, plural, onRefresh }: Props) {
  const ageMin = data.pricesFetchedAt === null ? null : (Date.now() - parseSqliteTimestamp(data.pricesFetchedAt)) / 60_000;
  const stale = ageMin === null || ageMin > STALE_MIN;
  const chip = <ProvenanceChip label="Price" source="poe.ninja (GGG exchange)" at={data.pricesFetchedAt} warnAfterMin={STALE_MIN} title={`league ${data.computedLeague}`} />;
  const note = draftNote(shown, plural);
  const tip = (
    <span className="block space-y-1">
      <span className="block">Prices: poe.ninja (GGG exchange){ageMin !== null && `, updated ${fmtAgeMin(ageMin)} ago`}.</span>
      {note !== null && <span className="block">{note}</span>}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
      <span className="inline-flex items-center gap-1.5">
        {count}
        <InfoTip tip={tip} label={`About these ${plural}`} align="start" />
      </span>
      {stale && chip}
      {data.exPerDiv === null && <span className="text-amber-300">no exchange rate yet — small prices shown in div</span>}
      <Button variant="ghost" size="sm" onClick={onRefresh} aria-label={`Refresh ${plural} prices`}>
        <RefreshCw aria-hidden className="h-4 w-4" />
      </Button>
    </div>
  );
}
