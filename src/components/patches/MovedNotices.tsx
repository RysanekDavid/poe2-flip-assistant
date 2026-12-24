import { ExternalLink, Info } from "lucide-react";
import { NEW_PATCH_NOTES_URL } from "../../lib/gameDataContract";

const LINK_CLASS = "inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 hover:underline";

/** What the list does and does not cover, and where GGG publishes the notes themselves. */
export function PatchesSourceLine() {
  return (
    <p className="text-sm text-neutral-400">
      Notes come from GGG&apos;s forum, from poe2db.tw (a community copy of the official notes) or are added by the site owner. Item
      data changes cover items only.{" "}
      <a href={NEW_PATCH_NOTES_URL} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
        Official patch notes
        <ExternalLink aria-hidden className="h-3.5 w-3.5" />
      </a>
    </p>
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
