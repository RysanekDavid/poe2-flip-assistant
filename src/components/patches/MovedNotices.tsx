import { ExternalLink, Info } from "lucide-react";

/** The only place GGG publishes PoE2 patch notes since 1.0.0. Linked for the reader, never fetched. */
export const NEW_PATCH_NOTES_URL = "https://pathofexile2.com/community/patch-notes";

const LINK_CLASS = "inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 hover:underline";

/** Persistent board-level context: why the newest official notes are not summarized here. */
export function PatchesMovedBanner() {
  return (
    <div role="note" className="flex items-start gap-2 rounded-md border border-line bg-neutral-900/70 p-3 text-sm text-neutral-300">
      <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
      <p>
        Since 1.0.0, GGG publishes PoE2 patch notes only on{" "}
        <a href={NEW_PATCH_NOTES_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
          pathofexile2.com/community/patch-notes
          <ExternalLink aria-hidden className="h-3.5 w-3.5" />
        </a>
        . Summaries here cover older notes and hotfixes still posted on the forum.
      </p>
    </div>
  );
}

/** A forum thread that only points at the new site: nothing is stored, so say where to read it. */
export function MovedPointerLine({ url }: { url: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-neutral-400">
      <Info aria-hidden className="h-4 w-4 text-neutral-400" />
      GGG moved patch notes to the new Patch Notes site — read this one there.
      <a href={url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        Open on pathofexile2.com
        <ExternalLink aria-hidden className="h-3.5 w-3.5" />
      </a>
    </p>
  );
}
