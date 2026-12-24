import { parseForumDateUtc } from "../core/patchImpact/patchTime";
import type { DataUpdate } from "./gameDataContract";
import type { PatchListItem } from "./patchesContract";

/** Patch threads and game data updates as one newest-first list. Pure. */

export type TimelineEntry =
  | { kind: "patch"; key: string; patch: PatchListItem }
  | { kind: "data"; key: string; update: DataUpdate };

const patchMs = (patch: PatchListItem): number | null =>
  parseForumDateUtc(patch.publishedAt ?? patch.publishedText);

/**
 * Patches keep the server's order; each update goes before the first patch older than it (a patch
 * published the same day stays above). While older patches are unloaded, an update older than
 * everything shown waits for them instead of being listed in the wrong place.
 */
export function mergeTimeline(
  patches: readonly PatchListItem[],
  updates: readonly DataUpdate[],
  hasOlder: boolean,
): TimelineEntry[] {
  const pending = [...updates].sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));
  const asEntry = (update: DataUpdate): TimelineEntry => ({ kind: "data", key: `data:${update.version}`, update });
  const out: TimelineEntry[] = [];
  for (const patch of patches) {
    const at = patchMs(patch);
    while (at !== null && pending[0] && Date.parse(pending[0].publishedOn) > at) out.push(asEntry(pending.shift()!));
    out.push({ kind: "patch", key: `patch:${patch.threadId}`, patch });
  }
  return hasOlder ? out : [...out, ...pending.map(asEntry)];
}
