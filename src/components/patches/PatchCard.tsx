"use client";

import { useId, useState } from "react";
import { ChevronDown, ExternalLink, RotateCcw } from "lucide-react";
import { assertOk, describeError } from "../../lib/clientWarn";
import type { DataUpdate } from "../../lib/gameDataContract";
import { resummarizeResponseSchema, type PatchCardData, type PatchListItem } from "../../lib/patchesContract";
import type { SummaryKind } from "../../sources/patchNotes/summaryContract";
import { Button } from "../ui/Button";
import { DataChangesSection } from "./DataChanges";
import { groupKindStyle } from "./groupKinds";
import { HotfixList } from "./HotfixList";
import { PatchCardFooter } from "./PatchCardFooter";
import { publishedLabel } from "./patchDates";
import { GroupIconView } from "./PatchGroupCard";
import { PatchNotesBlock } from "./PatchNotesBlock";

interface PatchCardProps {
  card: PatchCardData;
  /** Item data changes of this version. */
  updates: readonly DataUpdate[];
  /** The newest version on the board: its badge carries the accent. */
  newest: boolean;
  /** Owner: may queue a fresh summary. */
  canResummarize: boolean;
  defaultOpen: boolean;
  onChanged: () => void;
}

/** The summary's own flag wins; otherwise a lettered version (1.0.0c) is a hotfix. */
function patchKindLabel(card: PatchCardData): "Hotfix" | "Patch" {
  const flagged = card.main.summary?.data?.hotfix;
  // a card that bundles a patch with its later hotfixes is still the patch
  if (flagged !== undefined && card.hotfixes.length === 0) return flagged ? "Hotfix" : "Patch";
  return /[a-z]$/i.test(card.version) ? "Hotfix" : "Patch";
}

function useResummarize(threadId: number, onChanged: () => void) {
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const run = (): void => {
    setState({ busy: true, error: null });
    const url = `/api/patches/${threadId}`;
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "resummarize" }) })
      .then(async (r) => {
        resummarizeResponseSchema.parse(await assertOk(r, url).json());
        setState({ busy: false, error: null });
        onChanged();
      })
      .catch((e: unknown) => {
        console.error("[patches] re-summarize failed", e);
        setState({ busy: false, error: describeError(e) });
      });
  };
  return { ...state, run };
}

const SOURCE_LABEL: Record<NonNullable<PatchListItem["textSource"]>, string> = {
  forum: "Official forum thread",
  "owner-paste": "Official patch notes",
  poe2db: "poe2db.tw page",
};

function HeaderRight({ card, canResummarize, onChanged }: Pick<PatchCardProps, "card" | "canResummarize" | "onChanged">) {
  const { main } = card;
  const resummarize = useResummarize(main.threadId, onChanged);
  // a forum thread keeps its own link even when the text shown came from poe2db
  const source = main.sourceUrl.startsWith("https://www.pathofexile.com/") ? "Official forum thread" : SOURCE_LABEL[main.textSource ?? "forum"];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-neutral-400">{publishedLabel(main)}</span>
      {canResummarize && main.bodyValid && (
        <Button size="sm" variant="ghost" onClick={resummarize.run} disabled={resummarize.busy} title="Queue a fresh AI summary (no new alert)" aria-label="Re-summarize this patch">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
        </Button>
      )}
      {resummarize.error && (
        <span role="alert" className="text-xs text-amber-300">
          re-summarize failed: {resummarize.error}
        </span>
      )}
      <a
        href={main.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={source}
        title={source}
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-sky-300 hover:bg-neutral-800 hover:text-sky-200"
      >
        <ExternalLink className="h-4 w-4" aria-hidden />
      </a>
    </div>
  );
}

/** One icon per group the summary has, so even a collapsed card says what kind of change it is. */
function GroupDots({ kinds }: { kinds: readonly SummaryKind[] }) {
  if (kinds.length === 0) return null;
  const labels = kinds.map((k) => groupKindStyle(k).label).join(" · ");
  return (
    <span className="flex shrink-0 items-center gap-1 opacity-70" title={labels}>
      {kinds.map((k) => (
        <GroupIconView key={k} icon={groupKindStyle(k).icon} />
      ))}
      <span className="sr-only">{labels}</span>
    </span>
  );
}

function VersionBadge({ version, newest }: { version: string; newest: boolean }) {
  const tone = newest ? "border-amber-400/40 text-amber-200" : "border-line text-neutral-300";
  return <span className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-sm ${tone}`}>{version}</span>;
}

export function PatchCard({ card, updates, newest, canResummarize, defaultOpen, onChanged }: PatchCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const kinds = [...new Set((card.main.summary?.data?.groups ?? []).map((g) => g.kind))];
  return (
    <section className="rounded-lg border border-line bg-surface/60 p-4">
      <header className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-2 ${open ? "mb-3" : ""}`}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={() => setOpen((o) => !o)}
          className="flex min-w-[min(100%,18rem)] flex-1 items-center gap-2 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
        >
          <ChevronDown aria-hidden className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform ${open ? "" : "-rotate-90"}`} />
          <VersionBadge version={card.version} newest={newest} />
          <span className="shrink-0 text-xs text-neutral-400">{patchKindLabel(card)}</span>
          <span className="min-w-0 truncate text-base font-semibold text-neutral-100">{card.main.title}</span>
          <GroupDots kinds={kinds} />
        </button>
        <HeaderRight card={card} canResummarize={canResummarize} onChanged={onChanged} />
      </header>
      {/* Mounted only while open: text and price impact load with the card, not for every collapsed one. */}
      {open && (
        <div id={bodyId} className="space-y-3">
          <HotfixList hotfixes={card.hotfixes} related={card.related} />
          <PatchNotesBlock patch={card.main} />
          {updates.map((update) => (
            <DataChangesSection key={update.version} update={update} />
          ))}
          <PatchCardFooter card={card} />
        </div>
      )}
    </section>
  );
}
