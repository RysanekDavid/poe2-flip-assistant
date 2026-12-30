import type { ReactNode } from "react";
import { Target } from "lucide-react";
import type { AffixSide, ItemViewLine } from "../../../core/itemView";
import { Tooltip } from "../Tooltip";
import type { ItemDiff } from "./itemDiff";
import { SideChip } from "./ItemFrame";
import { MOD_TONE } from "./itemTone";

/** The affix block of an item window: one row per modifier, what left, and the free slots. */

const SIDE_ORDER: Record<AffixSide, number> = { prefix: 0, suffix: 1, any: 2 };

const ORIGIN_WORD: Partial<Record<ItemViewLine["origin"], string>> = { fractured: "fractured", crafted: "crafted", desecrated: "desecrated" };

const tierTitle = (l: ItemViewLine): string | undefined =>
  l.tier ? `${l.side}, tier ${l.tier.rank} of ${l.tier.of} (counts up from the lowest)` : undefined;

/**
 * Makes rows tappable: each call wraps a row's content in the caller's control. The content is
 * phrasing only, and the wrapper supplies the row's flex layout.
 */
export interface ItemInteraction {
  line: (line: ItemViewLine, content: ReactNode) => ReactNode;
  slot: (side: "prefix" | "suffix", index: number, content: ReactNode) => ReactNode;
}

function LineContent({ line, fresh }: { line: ItemViewLine; fresh: boolean }) {
  const word = ORIGIN_WORD[line.origin];
  return (
    <>
      <SideChip side={line.side} tier={line.tier ? `T${line.tier.rank}` : undefined} title={tierTitle(line)} />
      <span className={`min-w-0 flex-1 whitespace-pre-line text-sm leading-5 ${MOD_TONE[line.origin]}`}>
        {line.hint ? (
          // a tap focuses it, so a phone reaches the hint too
          <Tooltip tip={line.hint} align="start">
            <span className="underline decoration-neutral-500 decoration-dotted underline-offset-4">{line.text}</span>
          </Tooltip>
        ) : (
          line.text
        )}
        {word && <span className="ml-1 text-xs not-italic opacity-80">({word})</span>}
      </span>
      {line.target && (
        <span title="the roll you are fishing for — not guaranteed" className="mt-0.5 shrink-0 text-amber-300">
          <Target aria-hidden className="h-3.5 w-3.5" />
          <span className="sr-only">target roll</span>
        </span>
      )}
      {fresh && <span className="shrink-0 text-xs leading-5 text-amber-300">new</span>}
    </>
  );
}

function Line({ line, fresh, interact }: { line: ItemViewLine; fresh: boolean; interact?: ItemInteraction }) {
  const content = <LineContent line={line} fresh={fresh} />;
  const lit = fresh ? "bg-amber-400/10 shadow-[inset_2px_0_0_theme(colors.accent)]" : "";
  if (interact) return <li className={`rounded-sm ${lit}`}>{interact.line(line, content)}</li>;
  return <li className={`flex items-start gap-1.5 rounded-sm pl-1 ${lit}`}>{content}</li>;
}

function OpenSlot({ side, index, interact }: { side: "prefix" | "suffix"; index: number; interact?: ItemInteraction }) {
  const content = (
    <>
      <SideChip side={side} />
      open {side}
    </>
  );
  const frame = "rounded-sm border border-dashed border-neutral-700 text-xs leading-5 text-neutral-400";
  if (interact) return <li className={frame}>{interact.slot(side, index, content)}</li>;
  return <li className={`flex items-center gap-1.5 pl-1 ${frame}`}>{content}</li>;
}

interface Props {
  lines: readonly ItemViewLine[];
  open: { prefix: number; suffix: number } | null;
  diff: ItemDiff;
  interact?: ItemInteraction;
}

export function ItemLines({ lines, open, diff, interact }: Props) {
  const ordered = [...lines].sort((a, b) => SIDE_ORDER[a.side] - SIDE_ORDER[b.side]);
  const slots = open ? (["prefix", "suffix"] as const).flatMap((side) => Array.from({ length: open[side] }, (_, index) => ({ side, index }))) : [];
  return (
    <ul aria-label="modifiers" className="space-y-0.5">
      {ordered.map((line) => (
        <Line key={line.key} line={line} fresh={diff.fresh.has(line.key)} interact={interact} />
      ))}
      {diff.gone.map((line) => (
        <li key={`gone-${line.key}`} className="flex items-start gap-1.5 pl-1">
          <SideChip side={line.side} />
          <span className="min-w-0 flex-1 whitespace-pre-line text-xs leading-5 text-neutral-400 line-through">{line.text}</span>
          <span className="shrink-0 text-xs leading-5 text-red-300">gone</span>
        </li>
      ))}
      {slots.map((s) => (
        <OpenSlot key={`${s.side}-${s.index}`} side={s.side} index={s.index} interact={interact} />
      ))}
      {ordered.length === 0 && slots.length === 0 && diff.gone.length === 0 && <li className="text-center text-xs italic text-neutral-400">no modifiers</li>}
    </ul>
  );
}
