"use client";

import { MIN_UPLIFT_SAMPLES, type BookMissing, type ModLiveValue, type ModPoolResponse, type ModPoolRow } from "../../../lib/tools/modPoolContract";
import { Button } from "../../ui/Button";
import { DataTable, type Column } from "../../ui/DataTable";
import { EmptyState } from "../../ui/EmptyState";
import { PhoneScroll } from "../../ui/PhoneScroll";
import { PriceChip } from "../../ui/PriceChip";
import { rowKeyOf, type LiveState } from "./modPoolClient";

const MISSING_TEXT: Record<BookMissing, string> = {
  "no-tier": "no tier of this mod rolls at this item level",
  unresolved: "the trade site has no filter for this line, so nothing can price it",
  "not-signed": "the app does not record this mod on its own",
  "pseudo-only": "only the total of these mods is recorded, so check this one live",
  unavailable: "the trade site's list of mods is unreachable right now",
};

interface Props {
  pool: ModPoolResponse;
  live: ReadonlyMap<string, LiveState>;
  /** Seconds left on a 429/503 cool-down (it blocks every row). */
  wait: number;
  /** A live value request is in flight: every row's button waits for it. */
  busy: boolean;
  onValue: (row: ModPoolRow) => void;
}

function FamilyCell({ r }: { r: ModPoolRow }) {
  const text = r.search?.line ?? r.best.text.split("\n")[0] ?? r.family;
  return (
    // the floor keeps a phone from squeezing the mod text to one letter per line
    <span className="inline-flex min-w-[11rem] items-center gap-1" title={`best tier: ${r.best.text.split("\n").join(" / ")}`}>
      {text}
      {r.search?.partial && (
        <span className="shrink-0 whitespace-nowrap rounded bg-neutral-800 px-1 text-xs text-amber-300" title={`this mod has ${r.search.lines} lines; prices look only at the first one`}>
          partial
        </span>
      )}
    </span>
  );
}

function TopCell({ r, ilvl }: { r: ModPoolRow; ilvl: number }) {
  const top = r.topReachable;
  if (!top) return <span className="text-neutral-500" title={`the lowest tier needs item level above ${ilvl}`}>—</span>;
  const capped = top.rank < r.tiers;
  const title = capped ? `${top.text} — the best tier needs item level ${r.best.level}` : `${top.text} — the best tier`;
  return (
    <span className={`tabular-nums ${capped ? "text-amber-400" : "text-neutral-200"}`} title={title}>
      T{top.rank}/{r.tiers} <span className="text-xs text-neutral-500">lvl {top.level}</span>
    </span>
  );
}

function FloorsCell({ r }: { r: ModPoolRow }) {
  if (r.floors.length === 0) return <span className="text-xs text-neutral-500" title="no verified currency floor for this rarity">none</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {r.floors.map((f) => (
        <span
          key={f.currency}
          title={
            f.softFloor
              ? `${f.currency}: every reachable tier is below ${f.floor} — the soft floor still rolls the top reachable tier`
              : `${f.currency}: cannot roll tiers below modifier level ${f.floor} (${f.cutTiers} of ${r.reachable} reachable tiers cut)`
          }
          className={`rounded px-1 text-xs tabular-nums ${f.softFloor ? "bg-amber-950/60 text-amber-400" : f.cutTiers > 0 ? "bg-neutral-800 text-neutral-300" : "text-neutral-500"}`}
        >
          {f.currency.split(" ")[0]} ≥{f.floor}: {f.softFloor ? "soft" : `−${f.cutTiers}`}
        </span>
      ))}
    </span>
  );
}

const PSEUDO_TIP = MISSING_TEXT["pseudo-only"];

function PseudoCell({ label, implicit }: { label: string; implicit: boolean }) {
  if (implicit) {
    return (
      <span className="text-neutral-500" title={`${PSEUDO_TIP}; this base's implicit already feeds ${label}, so every recorded item carries it`}>
        —
      </span>
    );
  }
  return (
    <span className="text-xs text-neutral-400" title={PSEUDO_TIP}>
      {label}
    </span>
  );
}

function BookCell({ r, ex }: { r: ModPoolRow; ex: number | null }) {
  if (r.pseudo) return <PseudoCell label={r.pseudo.label} implicit={r.pseudo.implicit} />;
  if (!r.book) {
    const why = r.bookMissing ? MISSING_TEXT[r.bookMissing] : "no recorded asks";
    return <span className="text-neutral-500" title={why}>—</span>;
  }
  const b = r.book;
  if (b.samples === 0) return <span className="text-neutral-500" title="no recorded asks for this stat on this base yet">—</span>;
  const uplift = b.upliftPct == null ? ` · a % over the base median needs ${MIN_UPLIFT_SAMPLES}+ samples` : "";
  return (
    <span className="inline-flex items-center gap-1.5" title={`trimmed median of ${b.samples} recorded asks${uplift}`}>
      <PriceChip div={b.valueDiv} exPerDiv={ex} source="book" />
      <span className="text-xs tabular-nums text-neutral-500">n{b.samples}</span>
      {b.upliftPct != null && (
        <span className={`text-xs tabular-nums ${b.upliftPct > 0 ? "text-emerald-400" : "text-neutral-400"}`} title="against the middle ask for all rare items on this base">
          {b.upliftPct > 0 ? "+" : ""}
          {b.upliftPct}%
        </span>
      )}
    </span>
  );
}

function LiveValue({ v, ex, cached }: { v: ModLiveValue; ex: number | null; cached: boolean }) {
  const ageMin = Math.max(0, Math.round((Date.now() - v.checkedAt) / 60_000));
  return (
    <span className="inline-flex items-center gap-1.5" title={`${v.samples} comparables of ${v.total} listed${cached ? " · shared cache" : ""}`}>
      <PriceChip div={v.valueDiv} exPerDiv={ex} source="trade" ageMin={ageMin} />
      <span className="text-xs tabular-nums text-neutral-500">
        n{v.samples}/{v.total}
      </span>
    </span>
  );
}

interface LiveCellProps {
  r: ModPoolRow;
  state: LiveState | undefined;
  ex: number | null;
  wait: number;
  busy: boolean;
  onValue: () => void;
}

function LiveCell({ r, state, ex, wait, busy, onValue }: LiveCellProps) {
  if (state?.kind === "done") return <LiveValue v={state.live} ex={ex} cached={state.cached} />;
  if (r.live) return <LiveValue v={r.live} ex={ex} cached />;
  if (!r.search?.statId) return <span className="text-neutral-500" title="the trade site has no filter for this mod">—</span>;
  const loading = state?.kind === "loading";
  return (
    <span className="inline-flex items-center gap-1.5">
      <Button size="sm" onClick={onValue} disabled={busy || wait > 0} title="one trade site search with your account's connection; the result is shared with everyone">
        {loading ? "searching…" : wait > 0 ? `retry in ${wait}s` : "Check live"}
      </Button>
      {state?.kind === "error" && (
        <span className="max-w-[14rem] truncate text-xs text-bad" title={state.error}>
          {state.error}
        </span>
      )}
    </span>
  );
}

function columns({ pool, live, wait, busy, onValue }: Props): Column<ModPoolRow>[] {
  const ex = pool.exaltPerDivine;
  return [
    { key: "side", header: "Side", width: "3rem", cell: (r) => <span className="text-xs text-neutral-400">{r.side}</span> },
    { key: "family", header: "Mod", wrap: true, tip: "the mod as the best tier you can reach at this item level", cell: (r) => <FamilyCell r={r} /> },
    { key: "top", header: `Best tier at ${pool.ilvl}`, tip: "the best tier this item level reaches, of all tiers: a higher number is better, so T8/8 is the top one. lvl is the item level it needs", cell: (r) => <TopCell r={r} ilvl={pool.ilvl} /> },
    { key: "floors", header: "Currency floors", tip: `how many weak tiers each currency skips on a ${pool.rarity} item: −3 = it can no longer roll the 3 weakest; soft = only the best reachable tier still rolls`, cell: (r) => <FloorsCell r={r} /> },
    { key: "book", header: "Seen for", tip: "what sellers asked for rare items on this base with this mod, as already recorded (no search) — not the mod's own price", cell: (r) => <BookCell r={r} ex={ex} /> },
    {
      key: "live",
      header: "Live price",
      tip: `one trade search on click: rare ${pool.base}, instant buyout, carrying this stat at ≥ the tier's lowest roll; shared for ${pool.cacheHours} h`,
      cell: (r) => <LiveCell r={r} state={live.get(rowKeyOf(r))} ex={ex} wait={wait} busy={busy} onValue={() => onValue(r)} />,
    },
    {
      key: "trade",
      header: "Trade",
      align: "right",
      cell: (r) =>
        r.tradeUrl ? (
          <a href={r.tradeUrl} target="_blank" rel="noreferrer" className="text-xs text-sky-400 hover:underline">
            open ↗
          </a>
        ) : (
          <span className="text-neutral-500">—</span>
        ),
    },
  ];
}

/** Side · Mod · Best tier · Currency floors · Seen for · Live price · trade link, prefixes then suffixes. */
export function ModPoolTable(props: Props) {
  return (
    <PhoneScroll>
      <DataTable
        columns={columns(props)}
        rows={props.pool.rows}
        rowKey={rowKeyOf}
        interactiveCells
        emptyState={<EmptyState icon="∅" sentence={`${props.pool.base} rolls no prefixes or suffixes.`} />}
      />
    </PhoneScroll>
  );
}
