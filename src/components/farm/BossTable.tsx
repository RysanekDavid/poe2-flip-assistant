"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { BossRow } from "../../lib/farmContract";
import { DataTable, detailRowId, type Column } from "../ui/DataTable";
import { EmptyState } from "../ui/EmptyState";
import { PhoneScroll } from "../ui/PhoneScroll";
import { BossNameCell, EntryCell, NetCell } from "./bossCells";
import { RiskCell } from "./bossRisk";

interface ColumnCtx {
  exPerDiv: number | null;
  expandedId: string | null;
  onToggle: (id: string) => void;
}

// A 1% width shrinks an auto-layout column to its content, so Entry cost sits right beside Boss
// and the slack goes to the numeric columns.
const SHRINK = "1%";
const DETAIL_PREFIX = "boss-detail";

// Five columns: common/rare drops ride under Profit, rare-drop odds under Chance to lose, and liquidity is a thin-market
// mark on Entry. No Div/hour column: it would need the player's own pace, and hand-typed paces
// were dropped (nobody keeps one up by hand).
function columns({ exPerDiv, expandedId, onToggle }: ColumnCtx): Column<BossRow>[] {
  return [
    { key: "boss", header: "Boss", width: SHRINK, cell: (r) => <BossNameCell r={r} exPerDiv={exPerDiv} expanded={r.id === expandedId} detailId={detailRowId(DETAIL_PREFIX, r.id)} onToggle={onToggle} /> },
    {
      key: "entry",
      header: "Entry cost",
      width: SHRINK,
      tip: "consumed per attempt — the cheaper of buying or crafting each item at today's prices. Hover for the breakdown; a drop mark = thin market, hard to buy in.",
      cell: (r) => <EntryCell r={r} exPerDiv={exPerDiv} />,
    },
    {
      key: "net",
      header: "Profit per kill",
      align: "right",
      tip: "average loot minus the entry, counting only drops with a price and a known rate. \"at least\" = some drops are left out, so a minus is not a sure loss; \"at most\" = part of the entry has no price. Common drops = guaranteed or 1 in 10 or better; rare drops = the rest, averaged per kill. Hover any number for its sources.",
      cell: (r) => <NetCell r={r} exPerDiv={exPerDiv} />,
    },
    {
      key: "risk",
      header: "Chance to lose",
      align: "right",
      tip: "chance one kill does not pay for its entry; dotted = there is a caveat (a drop without a known rate, a weak source, or an entry cost left out), hover it. Under it: how often any rare drop falls.",
      cell: (r) => <RiskCell r={r} />,
    },
    {
      key: "open",
      header: "",
      width: "2rem",
      cell: (r) => <ChevronRight aria-hidden className={`h-4 w-4 text-neutral-500 transition-transform ${r.id === expandedId ? "rotate-90" : ""}`} />,
    },
  ];
}

interface Props {
  /** Board order: the server's net ranking (farmBoard.ts). */
  bosses: BossRow[];
  /** The boss whose detail is open under its row; null = all closed. */
  expandedId: string | null;
  onToggle: (id: string) => void;
  renderDetail: (bossId: string) => ReactNode;
  exPerDiv: number | null;
}

/** Pinnacle bosses by net per kill; a row opens its entry and drops under it. */
export function BossTable({ bosses, expandedId, onToggle, renderDetail, exPerDiv }: Props) {
  return (
    <PhoneScroll>
      <DataTable
        columns={columns({ exPerDiv, expandedId, onToggle })}
        rows={bosses}
        rowKey={(r) => r.id}
        onRowClick={(r) => onToggle(r.id)}
        expandedKey={expandedId ?? undefined}
        detailIdPrefix={DETAIL_PREFIX}
        renderExpanded={(r) => renderDetail(r.id)}
        interactiveCells
        tall
        emptyState={<EmptyState icon={null} sentence="No boss data — the curated loot tables did not load." />}
      />
    </PhoneScroll>
  );
}
