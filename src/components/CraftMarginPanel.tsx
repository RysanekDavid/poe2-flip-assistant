"use client";

import { useEffect, useRef, useState } from "react";
import { Diamond, Gem, Loader2, Play, Shield, Sword } from "lucide-react";
import { loadSavedSession } from "./craft/CraftSessionWizard";
import { AffordableFilter } from "./craft/cost/BudgetControl";
import { useCraftMargins } from "./craft/CraftMarginsContext";
import { useCraftQuotes } from "./craft/CraftQuotesContext";
import type { RecipeView } from "./craft/craftView";
import { HotClassPicker, useHotClass } from "./craft/HotClassPicker";
import { RecipeList } from "./craft/RecipeList";
import { isCraftable, type RecipeQuote } from "./craft/craftQuote";
import { recipeRowId, type DomainMeta } from "./craft/RecipeRow";
import { ScannerBanner } from "./craft/ScannerBanner";
import { scannerBlockedReason } from "../lib/craftScannerContract";
import { Button } from "./ui/Button";
import { Panel } from "./ui/Panel";
import { useNavMode } from "./shell/NavModeProvider";
import type { CraftDomain } from "../core/craftRecipes";

/** Each craft domain keeps its own art and name — the procedures differ per item class. */
export const CRAFT_DOMAINS: Record<CraftDomain, DomainMeta> = {
  jewel: { title: "Jewel", icon: Gem },
  weapon: { title: "Weapon", icon: Sword },
  jewellery: { title: "Jewellery", icon: Diamond },
  armour: { title: "Armour", icon: Shield },
};

export const RECIPE_FILTERS = ["all", "profitable", "jewel", "weapon", "jewellery", "armour"] as const;
export type RecipeFilter = (typeof RECIPE_FILTERS)[number];

const FILTER_LABEL: Record<RecipeFilter, string> = {
  all: "All",
  profitable: "Profitable",
  jewel: "Jewel",
  weapon: "Weapon",
  jewellery: "Jewellery",
  armour: "Armour",
};

export function matchesFilter(r: RecipeView, quote: RecipeQuote | undefined, filter: RecipeFilter): boolean {
  if (filter === "all") return true;
  if (filter === "profitable") return quote != null && isCraftable(quote) && (quote.evDiv ?? 0) > 0;
  return r.domain === filter;
}

/** EV rank: priced recipes by EV descending, unpriced ones last (a finite floor: two of them must compare equal). */
const evRank = (q: RecipeQuote | undefined): number => q?.evDiv ?? -Number.MAX_VALUE;

/** Owner-only "queue refresh" (re-prices ALL domains on the poller); `blocked` = why nothing would consume it. */
function RefreshButton({ blocked, onNotice, onError }: { blocked: string | null; onNotice: (s: string) => void; onError: (s: string) => void }) {
  const [refreshing, setRefreshing] = useState(false);
  const refreshNow = async (): Promise<void> => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const res = await fetch("/api/craft/margins", { method: "POST" });
      const d = (await res.json()) as { queued?: boolean; error?: string };
      if (!res.ok || d.error) onError(d.error ?? `refresh failed (${res.status})`);
      else onNotice("refresh queued — the poller picks it up within ~20s");
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <Button size="sm" onClick={() => void refreshNow()} disabled={refreshing || blocked != null} title={blocked ?? "queue a full re-price on the poller (owner)"}>
      {refreshing ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Play aria-hidden className="h-4 w-4" />} queue refresh
    </Button>
  );
}

function FilterChips({ filter, onFilter, counts }: { filter: RecipeFilter; onFilter: (f: RecipeFilter) => void; counts: Record<RecipeFilter, number> }) {
  return (
    <div role="group" aria-label="Filter recipes" className="mb-3 flex flex-wrap gap-1.5">
      {RECIPE_FILTERS.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={f === filter}
          onClick={() => onFilter(f)}
          className={`h-8 rounded-md border px-3 text-sm ${
            f === filter ? "border-amber-400/50 bg-amber-400/10 text-amber-100" : "border-line text-neutral-400 hover:border-neutral-600 hover:text-neutral-100"
          }`}
        >
          {FILTER_LABEL[f]} <span className="tabular-nums text-neutral-400">{counts[f]}</span>
        </button>
      ))}
    </div>
  );
}

/** Expanded-card set; a craft session in progress re-expands its card after a refresh/alt-tab. */
function useOpenCards() {
  const [open, setOpen] = useState<Set<string>>(new Set());
  useEffect(() => {
    const saved = loadSavedSession();
    if (saved) setOpen((prev) => new Set(prev).add(saved.recipeKey));
  }, []);
  const toggle = (key: string): void =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const add = (key: string): void => setOpen((prev) => new Set(prev).add(key));
  return { open, toggle, add };
}

/** A pick opened from the budget panel: drop the filter that may hide it, expand it and bring it into view. */
function useOpenRequest(unfiltered: boolean, clearFilters: () => void, cards: ReturnType<typeof useOpenCards>): void {
  const { openRequest } = useCraftQuotes();
  const pending = useRef<string | null>(null);
  const latest = useRef({ add: cards.add, clearFilters });
  latest.current = { add: cards.add, clearFilters };
  useEffect(() => {
    if (!openRequest) return;
    pending.current = openRequest.key;
    latest.current.clearFilters();
    latest.current.add(openRequest.key);
  }, [openRequest]);
  // after every render: the row is in its final place only once the filter is gone and the card is open
  useEffect(() => {
    const key = pending.current;
    const row = key != null && unfiltered && cards.open.has(key) ? document.getElementById(recipeRowId(key)) : null;
    if (!row) return;
    pending.current = null;
    row.scrollIntoView({ block: "start", behavior: "smooth" });
  });
}

/** The recipe checks predate the current game data; the operator step lives in the owner's tooltip only. */
function StaleAuditNotice({ patch }: { patch: string }) {
  const { me } = useNavMode();
  const ownerHint = me.role === "owner" ? "Owner: run npm run craft:audit-recipes and commit recipe-audit.json." : undefined;
  return (
    <p role="alert" title={ownerHint} className="mb-3 rounded-md border border-amber-400/40 bg-amber-950/20 px-3 py-2 text-sm text-amber-300">
      The game data changed since these recipes were last checked (against {patch}) — the legality and &ldquo;stale&rdquo; badges may be off
      until the next check.
    </p>
  );
}

/**
 * Every recipe in one panel, sectioned by the cost of one try and ranked by modelled EV per attempt
 * inside a section, narrowed by filter chips and the player's budget; each row
 * expands to the full derivation + guide and launches an interactive craft session. Read-only
 * pricing; the human crafts.
 */
export function CraftMarginPanel() {
  const { data, error } = useCraftMargins();
  const [filter, setFilter] = useState<RecipeFilter>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const cards = useOpenCards();
  const { budget, quotes } = useCraftQuotes();
  const [pickedClass, pickClass] = useHotClass(data?.hot ?? null);
  useOpenRequest(filter === "all", () => setFilter("all"), cards);
  const quoteOf = new Map(quotes.map((q) => [q.key, q]));
  // an open card holds the player's craft session: no class filter may hide it
  const hot = (data?.recipes ?? []).filter((r) => pickedClass === null || r.hotFor.includes(pickedClass) || cards.open.has(r.key));
  const all = hot.sort((a, b) => evRank(quoteOf.get(b.key)) - evRank(quoteOf.get(a.key)));
  const counts = Object.fromEntries(RECIPE_FILTERS.map((f) => [f, all.filter((r) => matchesFilter(r, quoteOf.get(r.key), f)).length])) as Record<RecipeFilter, number>;
  const recipes = all.filter((r) => matchesFilter(r, quoteOf.get(r.key), filter));
  const status = data ? (data.enabled ? `auto · stalest every ${data.intervalMin} min` : "off") : null;
  const blocked = data ? scannerBlockedReason(data.scanner) : null;
  const refresh = data?.canRefresh ? <RefreshButton blocked={blocked} onNotice={setNotice} onError={setActionErr} /> : null;
  return (
    <Panel title="Recipes" right={<>{status && <span className="text-xs text-neutral-400">{status}</span>}{refresh}</>}>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        {data && <HotClassPicker info={data.hot} picked={pickedClass} onPick={pickClass} />}
        <AffordableFilter budget={budget} />
      </div>
      <FilterChips filter={filter} onFilter={setFilter} counts={counts} />
      {notice && <p className="mb-3 text-sm text-sky-400">{notice}</p>}
      {(error ?? actionErr) && <p role="alert" className="mb-3 text-sm text-bad">error: {error ?? actionErr}</p>}
      {data && <ScannerBanner scanner={data.scanner} unpriced={!data.recipes.some((r) => r.report)} />}
      {data && !data.audit.current && <StaleAuditNotice patch={data.audit.gameDataPatch} />}
      <RecipeList
        recipes={recipes}
        budget={budget}
        ex={data?.exaltPerDivine ?? null}
        icons={data?.icons ?? {}}
        intervalMin={data?.intervalMin ?? 0}
        domains={CRAFT_DOMAINS}
        pickedClass={pickedClass}
        open={cards.open}
        onToggle={cards.toggle}
        onOpen={cards.add}
      />
      {recipes.length === 0 && !error && <p className="py-3 text-center text-sm text-neutral-400">{data ? "No recipe matches this filter." : "Loading recipes…"}</p>}
    </Panel>
  );
}
