import type { ReactNode } from "react";
import { ItemArt } from "../ItemArt";
import { RARITY_TONE, type Rarity } from "./itemTone";

/**
 * The in-game tooltip shell every item view shares: a dark frame, a header in the rarity's colour
 * and the diamond separators between blocks.
 */

export function Separator() {
  return (
    <div aria-hidden className="my-1.5 flex items-center justify-center gap-1.5">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-700/60" />
      <span className="h-1.5 w-1.5 rotate-45 border border-amber-600/70 bg-amber-900/40" />
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-700/60" />
    </div>
  );
}

interface FrameProps {
  title: string;
  subtitle: string;
  rarity: Rarity;
  art: string | null;
  /** Drawn when there is no art, so the header never shows a broken or empty box. */
  glyph?: ReactNode;
  children: ReactNode;
  /** Header-right control (the planner's "change base"). */
  action?: ReactNode;
}

export function ItemFrame({ title, subtitle, rarity, art, glyph, children, action }: FrameProps) {
  const tone = RARITY_TONE[rarity];
  const picture = art ? <img src={art} alt="" className="max-h-full max-w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,.8)]" /> : glyph;
  return (
    <div className={`overflow-hidden rounded-md border ${tone.border} bg-[#0c0a08] shadow-[0_0_0_1px_rgba(0,0,0,.8),0_8px_24px_rgba(0,0,0,.5)]`}>
      <div className={`relative flex items-center gap-2 border-b ${tone.border} bg-gradient-to-b ${tone.header} to-[#120d08] px-2 py-2 sm:gap-3 sm:px-3`}>
        <span aria-hidden className={`absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent ${tone.rule} to-transparent`} />
        {picture && <span className="flex h-10 w-10 shrink-0 items-center justify-center sm:h-14 sm:w-14">{picture}</span>}
        <div className="min-w-0 flex-1 text-center">
          <p className={`text-balance break-words text-base font-semibold leading-tight tracking-wide [font-variant:small-caps] sm:text-lg ${tone.name}`}>{title}</p>
          <p className={`text-xs ${tone.sub}`}>{subtitle}</p>
        </div>
        {action ?? (picture && <span aria-hidden className="hidden w-6 sm:block" />)}
      </div>
      <div className="px-2 py-2.5 sm:px-3">{children}</div>
    </div>
  );
}

/** "P" / "S" gutter chip with the tier marker of the advanced (Alt) tooltip. */
export function SideChip({ side, tier, title }: { side: "prefix" | "suffix" | "any"; tier?: string; title?: string }) {
  const letter = side === "any" ? "?" : side === "prefix" ? "P" : "S";
  return (
    <span
      title={title ?? (side === "any" ? "either side" : side)}
      className="inline-flex h-5 min-w-[2.75rem] shrink-0 items-center justify-center gap-1 rounded-sm border border-neutral-700 bg-neutral-900 px-1 text-xs tabular-nums text-neutral-300"
    >
      <span className="font-semibold">{letter}</span>
      {tier && <span className="text-neutral-400">{tier}</span>}
    </span>
  );
}

/** A small art badge (essence, bone, catalyst) with its name as the hover text. */
export function ArtBadge({ src, label }: { src: string | null; label: string }) {
  return (
    <span title={label} className="inline-flex shrink-0 items-center">
      <ItemArt src={src} size={5} alt={label} />
    </span>
  );
}
