"use client";

import { useCallback, useState } from "react";
import { RefreshCw, ScrollText, TriangleAlert } from "lucide-react";
import { assertOk, describeError, warnOnFailure } from "../../lib/clientWarn";
import { patchesResponseSchema, type PatchCardData, type PatchesResponse } from "../../lib/patchesContract";
import { useVisiblePoll } from "../../lib/useVisiblePoll";
import { Button } from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { PageHeader } from "../ui/PageHeader";
import { mergeTimeline, type TimelineEntry } from "../../lib/patchesTimeline";
import { DataUpdateCard } from "./DataUpdateCard";
import { PatchesSourceLine } from "./MovedNotices";
import { PasteNotesForm } from "./PasteNotesForm";
import { PatchCard } from "./PatchCard";
import { useDataUpdates } from "./useDataUpdates";
import artPatches from "../../assets/Patches.png";

// The poller checks the sources every 30 to 60 minutes; a quarter-hour poll shows a new summary promptly.
const POLL_MS = 15 * 60_000;
const ROUTE = "/api/patches";
const PAGE = 10;
// The newest few are what a player opens the tab for; older ones start collapsed.
const OPEN_BY_DEFAULT = 3;

async function fetchPage(before: string | null): Promise<PatchesResponse> {
  const params = new URLSearchParams({ limit: String(PAGE) });
  if (before != null) params.set("before", before);
  const url = `${ROUTE}?${params.toString()}`;
  const response = await fetch(url, { cache: "no-store" });
  return patchesResponseSchema.parse(await assertOk(response, ROUTE).json());
}

function usePatches() {
  const [first, setFirst] = useState<PatchesResponse | null>(null);
  const [older, setOlder] = useState<{ cards: PatchCardData[]; nextBefore: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const load = useCallback(() => {
    fetchPage(null)
      .then((page) => {
        setFirst(page);
        setError(null);
      })
      .catch((e: unknown) => {
        warnOnFailure("[patches] list")(e);
        setError(describeError(e));
      });
  }, []);
  useVisiblePoll(load, POLL_MS);
  const cursor = older ? older.nextBefore : (first?.nextBefore ?? null);
  const loadOlder = (): void => {
    if (cursor == null) return;
    setLoadingOlder(true);
    fetchPage(cursor)
      .then((page) => setOlder((prev) => ({ cards: [...(prev?.cards ?? []), ...page.cards], nextBefore: page.nextBefore })))
      .catch((e: unknown) => {
        warnOnFailure("[patches] older page")(e);
        setError(describeError(e));
      })
      .finally(() => setLoadingOlder(false));
  };
  // A poll can bring a new patch that pushes a card into the "older" range: never list it twice.
  const shown = new Set(first?.cards.map((card) => card.key) ?? []);
  const cards = [...(first?.cards ?? []), ...(older?.cards ?? []).filter((card) => !shown.has(card.key))];
  return { first, cards, error, reload: load, loadOlder, hasOlder: cursor != null, loadingOlder };
}

const LEGEND =
  "Summaries are AI-generated from the official patch text and can be wrong or incomplete; verify anything that matters in-game " +
  "or in the linked notes. Trading impact is a hint, not a price prediction. New patches also reach the alert feed (and Discord, " +
  "if enabled in Alerts). Very long notes are summarized from their first part and say so.";

function Timeline({ entries, canResummarize, onChanged }: { entries: TimelineEntry[]; canResummarize: boolean; onChanged: () => void }) {
  const newestCard = entries.find((entry) => entry.kind === "card")?.key;
  return entries.map((entry, index) =>
    entry.kind === "data" ? (
      <DataUpdateCard key={entry.key} update={entry.update} defaultOpen={index < OPEN_BY_DEFAULT} />
    ) : (
      <PatchCard key={entry.key} card={entry.card} updates={entry.updates} newest={entry.key === newestCard} canResummarize={canResummarize} defaultOpen={index < OPEN_BY_DEFAULT} onChanged={onChanged} />
    ),
  );
}

export function PatchesBoard() {
  const { first, cards, error, reload, loadOlder, hasOlder, loadingOlder } = usePatches();
  const data = useDataUpdates();
  const [pasting, setPasting] = useState(false);
  const entries = mergeTimeline(cards, data.updates, hasOlder);
  const refresh = (): void => {
    reload();
    data.reload();
  };
  const loadError = error ?? data.error;
  return (
    <div className="space-y-4">
      <PageHeader
        title="Patch notes"
        purpose="See what each PoE2 patch changed and what it may mean for prices."
        legend={LEGEND}
        art={artPatches.src}
        action={
          <>
            {first?.canResummarize && (
              <Button size="sm" onClick={() => setPasting((open) => !open)} aria-expanded={pasting}>
                Add patch notes
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={refresh} aria-label="Refresh patch notes">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Refresh
            </Button>
          </>
        }
      />
      <PatchesSourceLine />
      {pasting && (
        <PasteNotesForm
          onSaved={() => {
            setPasting(false);
            reload();
          }}
        />
      )}
      {loadError && (
        <EmptyState icon={<TriangleAlert className="h-5 w-5 text-amber-300" />} sentence={`Could not load patch notes: ${loadError}`} />
      )}
      {first && entries.length === 0 && (
        <EmptyState icon={<ScrollText className="h-5 w-5" />} sentence="No patch notes stored yet — the poller fills this after its first check." />
      )}
      {!first && !error && <p className="text-sm text-neutral-400">Loading patch notes…</p>}
      {first && <Timeline entries={entries} canResummarize={first.canResummarize} onChanged={reload} />}
      {hasOlder && (
        <div className="flex justify-center">
          <Button size="sm" onClick={loadOlder} disabled={loadingOlder}>
            {loadingOlder ? "Loading…" : "Show older patches"}
          </Button>
        </div>
      )}
    </div>
  );
}
