import { modLines } from "../../../core/tools/craftmoves/intent";
import type { ItemView, ItemViewLine } from "../../../core/itemView";
import type { ItemHeaderView, ItemStateView } from "../../../lib/tools/craftMovesContract";
import { rarityOf } from "../../ui/item/itemTone";

/** A pasted item as the shared item window draws it. Line keys are the intent filter's keys. */
export function pastedItemView(state: ItemStateView, header: ItemHeaderView): ItemView {
  const lines = modLines(state).map((line, i): ItemViewLine => {
    const tier = state.affixes[i]?.tier ?? null;
    return {
      key: line.key,
      side: line.side ?? "any",
      origin: line.unrevealed ? "hidden" : line.fractured ? "fractured" : line.kind,
      text: line.text,
      tier,
      target: false,
    };
  });
  const { openPrefixes: p, openSuffixes: s } = state;
  return {
    name: header.name,
    baseName: state.baseType ?? "unknown base",
    itemClass: state.itemClass ?? "Items",
    rarity: rarityOf(state.rarity),
    ilvl: state.ilvl,
    properties: [],
    quality: state.quality ?? 0,
    qualityNote: null,
    sockets: 0,
    augments: header.runes,
    implicits: [...new Set(header.implicits)],
    lines,
    // only proven slots are drawn: an unknown side shows none rather than a guess
    open: p == null && s == null ? null : { prefix: p ?? 0, suffix: s ?? 0 },
    corrupted: state.corrupted,
    sanctified: false,
  };
}
