import type { DataUpdate } from "./gameDataContract";
import type { PatchCardData } from "./patchesContract";
import { compareVersions, normalizeVersion } from "./patchVersions";

/** Version cards and game data updates as one newest-first list. Pure. */

export type TimelineEntry =
  | { kind: "card"; key: string; card: PatchCardData; updates: DataUpdate[] }
  /** A data update whose version has no patch notes yet. */
  | { kind: "data"; key: string; update: DataUpdate };

const olderThan = (card: PatchCardData, patch: string): boolean => {
  const version = normalizeVersion(card.version);
  return version !== null && compareVersions(version, patch) < 0;
};

/**
 * A data update belongs inside the card of its version. Without one it is listed by version, and
 * while older cards are unloaded an update older than everything shown waits for them.
 */
export function mergeTimeline(
  cards: readonly PatchCardData[],
  updates: readonly DataUpdate[],
  hasOlder: boolean,
): TimelineEntry[] {
  const sorted = [...updates].sort((a, b) => b.publishedOn.localeCompare(a.publishedOn));
  const out: TimelineEntry[] = cards.map((card) => ({
    kind: "card",
    key: `card:${card.key}`,
    card,
    updates: sorted.filter((update) => update.patch === card.version),
  }));
  const carded = new Set(cards.map((card) => card.version));
  for (const update of sorted.filter((u) => !carded.has(u.patch)).reverse()) {
    const entry: TimelineEntry = { kind: "data", key: `data:${update.version}`, update };
    const index = out.findIndex((other) => other.kind === "card" && olderThan(other.card, update.patch));
    if (index >= 0) out.splice(index, 0, entry);
    else if (!hasOlder) out.push(entry);
  }
  return out;
}
