import type { ItemView } from "../../../core/itemView";
import { diffItems, type ItemDiff } from "./itemDiff";
import { ClassGlyph } from "./itemArt";
import { ItemFrame, Separator } from "./ItemFrame";
import { ItemLines, type ItemInteraction } from "./ItemLines";
import { singular } from "./itemNoun";
import { MOD_TONE } from "./itemTone";
import { GameImg } from "../GameImg";

/** One item the way the game shows it. Give `previous` to mark what a step added and removed. */

function Stats({ item }: { item: ItemView }) {
  return (
    <div className="space-y-0.5 text-center text-xs text-neutral-400">
      {item.quality > 0 && (
        <p>
          Quality{item.qualityNote ? ` (${item.qualityNote})` : ""}: <span className="text-[#aaaaff]">+{item.quality}%</span>
        </p>
      )}
      {item.properties.map((p) => (
        <p key={p.label}>
          {p.label}: <span className={p.augmented ? "text-[#aaaaff]" : "text-neutral-200"}>{p.value}</span>
        </p>
      ))}
      {item.ilvl !== null && (
        <p>
          Item Level: <span className="text-neutral-200">{item.ilvl}</span>
        </p>
      )}
    </div>
  );
}

function Sockets({ item }: { item: ItemView }) {
  if (item.sockets === 0 && item.augments.length === 0) return null;
  return (
    <>
      <Separator />
      {item.sockets > 0 && (
        <p className="flex items-center justify-center gap-1" title={`${item.sockets} augment socket${item.sockets > 1 ? "s" : ""}`}>
          <span className="sr-only">{item.sockets} augment sockets</span>
          {Array.from({ length: item.sockets }, (_, i) => (
            <span key={i} aria-hidden className="h-3 w-3 rounded-full border border-amber-600/70 bg-neutral-900" />
          ))}
        </p>
      )}
      {item.augments.map((text, i) => (
        <p key={i} className={`whitespace-pre-line text-center text-xs ${MOD_TONE.rune}`}>
          {text}
        </p>
      ))}
    </>
  );
}

interface Props {
  item: ItemView;
  previous?: ItemView | null;
  /** Live art for a base with no self-hosted icon (a comparable listing's). */
  liveIcon?: string | null;
  /** A remark under the mods, e.g. what the window leaves out. */
  note?: string | null;
  /** Makes mods and open slots tappable. */
  interact?: ItemInteraction;
}

export function ItemWindow({ item, previous = null, liveIcon = null, note = null, interact }: Props) {
  const diff: ItemDiff = diffItems(previous, item);
  const title = item.name ?? item.baseName;
  const subtitle = `${item.rarity} ${singular(item.itemClass)}${item.name ? ` · ${item.baseName}` : ""}`;
  return (
    <ItemFrame
      title={title}
      subtitle={subtitle}
      rarity={item.rarity}
      picture={
        <GameImg
          src={liveIcon}
          baseName={item.baseName}
          className="max-h-full max-w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,.8)]"
          fallback={<ClassGlyph itemClass={item.itemClass} className="h-9 w-9" />}
        />
      }
    >
      <Stats item={item} />
      <Sockets item={item} />
      {item.implicits.length > 0 && (
        <>
          <Separator />
          {item.implicits.map((line) => (
            <p key={line} className={`whitespace-pre-line text-center text-sm ${MOD_TONE.implicit}`}>
              {line}
            </p>
          ))}
        </>
      )}
      <Separator />
      <ItemLines lines={item.lines} open={item.open} diff={diff} interact={interact} />
      {note && <p className="pt-1 text-center text-xs italic text-neutral-400">{note}</p>}
      {(item.corrupted || item.sanctified) && <Separator />}
      {item.sanctified && <p className="text-center text-sm font-semibold text-amber-200">Sanctified</p>}
      {item.corrupted && <p className="text-center text-sm font-semibold text-red-400">Corrupted</p>}
    </ItemFrame>
  );
}
