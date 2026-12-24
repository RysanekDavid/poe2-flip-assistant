"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { PatchListItem } from "../../lib/patchesContract";
import { PatchNotesBlock } from "./PatchNotesBlock";
import { publishedLabel } from "./patchDates";
import { ReviewNote } from "./ReviewNote";

function RelatedThread({ patch }: { patch: PatchListItem }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <div className="flex items-center gap-2 text-sm">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-1 text-left text-neutral-300 hover:text-neutral-100">
          <ChevronDown aria-hidden className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "" : "-rotate-90"}`} />
          <span className="min-w-0 truncate">{patch.title}</span>
        </button>
        <span className="shrink-0 text-xs text-neutral-500">{publishedLabel(patch)}</span>
        <a href={patch.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${patch.title}`} className="shrink-0 text-sky-300 hover:text-sky-200">
          <ExternalLink aria-hidden className="h-3.5 w-3.5" />
        </a>
      </div>
      {open && (
        <div className="mt-2 space-y-3 pl-4">
          <PatchNotesBlock patch={patch} />
          {/* the Coach gate counts every thread, so the owner must see each one's state */}
          <p className="text-right text-xs">
            <ReviewNote patch={patch} />
          </p>
        </div>
      )}
    </li>
  );
}

/** Hotfixes written into the notes text, and the version's other forum threads. */
export function HotfixList({ hotfixes, related }: { hotfixes: readonly string[]; related: readonly PatchListItem[] }) {
  if (hotfixes.length === 0 && related.length === 0) return null;
  return (
    <div className="space-y-1">
      {hotfixes.length > 0 && (
        <p className="flex flex-wrap items-center gap-1 text-xs text-neutral-400">
          Includes
          {hotfixes.map((label) => (
            <span key={label} className="rounded border border-line px-1.5 py-0.5 text-neutral-300">
              {label}
            </span>
          ))}
        </p>
      )}
      {related.length > 0 && (
        <div>
          <p className="text-xs text-neutral-400">Other threads of this version</p>
          <ul className="mt-1 space-y-1">
            {related.map((patch) => (
              <RelatedThread key={patch.threadId} patch={patch} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
