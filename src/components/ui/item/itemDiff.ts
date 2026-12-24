import type { ItemView, ItemViewLine } from "../../../core/itemView";

/** What one step did to the item: lines that arrived or changed, and lines that left. */
export interface ItemDiff {
  fresh: ReadonlySet<string>;
  gone: ItemViewLine[];
}

const signature = (l: ItemViewLine): string => `${l.origin}|${l.text}`;

export function diffItems(previous: ItemView | null, next: ItemView): ItemDiff {
  if (!previous) return { fresh: new Set(), gone: [] };
  const before = new Map(previous.lines.map((l) => [l.key, l]));
  const after = new Set(next.lines.map((l) => l.key));
  // same key, different origin or text = changed by the step (fractured, raised by quality)
  const fresh = new Set(next.lines.filter((l) => before.get(l.key) === undefined || signature(before.get(l.key)!) !== signature(l)).map((l) => l.key));
  return { fresh, gone: previous.lines.filter((l) => !after.has(l.key)) };
}

/** True when nothing a player would see differs between the two states. */
export function sameItem(a: ItemView, b: ItemView): boolean {
  const flat = (v: ItemView): string =>
    JSON.stringify([v.rarity, v.quality, v.qualityNote, v.sockets, v.augments, v.corrupted, v.sanctified, v.lines.map((l) => [l.key, signature(l)])]);
  return flat(a) === flat(b);
}
