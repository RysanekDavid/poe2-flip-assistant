"use client";

import { useState, type ReactNode } from "react";
import { Bookmark } from "lucide-react";
import { lineBlockReason, modLines, type Intent, type ModLine, type Side } from "../../../core/tools/craftmoves/intent";
import type { CraftMovesResponse, ItemStateView } from "../../../lib/tools/craftMovesContract";
import type { ItemInteraction } from "../../ui/item/ItemLines";
import { ItemWindow } from "../../ui/item/ItemWindow";
import { MOD_TONE } from "../../ui/item/itemTone";
import { Tooltip } from "../../ui/Tooltip";
import { pastedItemView } from "./pastedItemView";

export interface ItemChoice {
  intent: Intent | null;
  /** Keys of the mods the player wants to keep: moves that can hit them are called out. */
  kept: ReadonlySet<string>;
  onIntent: (intent: Intent | null) => void;
  onKeep: (key: string) => void;
}

const ROW = "flex w-full items-start gap-1.5 rounded-sm py-1 pl-1 text-left";
const TAPPABLE = `${ROW} cursor-pointer hover:bg-neutral-800/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400`;

function Choice({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`rounded-md border px-2 py-1 text-xs ${pressed ? "border-amber-400/70 bg-amber-400/15 text-amber-100" : "border-neutral-600 text-neutral-200 hover:border-neutral-400"}`}
    >
      {children}
    </button>
  );
}

interface RowProps {
  mod: ModLine;
  locked: string | null;
  open: boolean;
  onToggle: () => void;
  choice: ItemChoice;
  content: ReactNode;
}

/** A modifier row: tapping it offers "change this mod" or "keep"; a mod no move can touch says why. */
function ModRow({ mod, locked, open, onToggle, choice, content }: RowProps) {
  const reason = lineBlockReason(mod, locked);
  const tag = mod.unmatched ? <span className="shrink-0 text-xs leading-5 text-amber-300">not recognised</span> : null;
  if (reason) {
    return (
      <Tooltip tip={reason} align="start">
        <span role="button" tabIndex={0} aria-disabled="true" className={`${ROW} cursor-help`}>
          {content}
          {tag}
        </span>
      </Tooltip>
    );
  }
  const changing = choice.intent?.kind === "change" && choice.intent.key === mod.key;
  const kept = choice.kept.has(mod.key);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={onToggle} className={`${TAPPABLE} ${changing ? "ring-1 ring-amber-400/70" : ""}`}>
        {content}
        {kept && (
          <span className="shrink-0 text-neutral-200" title="marked to keep">
            <Bookmark aria-hidden className="h-4 w-4 fill-current" />
            <span className="sr-only">marked to keep</span>
          </span>
        )}
      </button>
      {open && (
        <span className="flex flex-wrap gap-1.5 pb-1.5 pl-1">
          <Choice pressed={changing} onClick={() => choice.onIntent(changing ? null : { kind: "change", key: mod.key })}>
            change this mod
          </Choice>
          <Choice pressed={kept} onClick={() => choice.onKeep(mod.key)}>
            keep
          </Choice>
        </span>
      )}
    </>
  );
}

interface SlotProps {
  side: Side;
  locked: string | null;
  open: boolean;
  onToggle: () => void;
  choice: ItemChoice;
  content: ReactNode;
}

function SlotRow({ side, locked, open, onToggle, choice, content }: SlotProps) {
  if (locked) {
    return (
      <Tooltip tip={locked} align="start">
        <span role="button" tabIndex={0} aria-disabled="true" className={`${ROW} cursor-help`}>
          {content}
        </span>
      </Tooltip>
    );
  }
  const filling = choice.intent?.kind === "fill" && choice.intent.side === side;
  return (
    <>
      <button type="button" aria-expanded={open} onClick={onToggle} className={`${TAPPABLE} items-center ${filling ? "ring-1 ring-amber-400/70" : ""}`}>
        {content}
      </button>
      {open && (
        <span className="flex gap-1.5 pb-1.5 pl-1">
          <Choice pressed={filling} onClick={() => choice.onIntent(filling ? null : { kind: "fill", side })}>
            fill this slot
          </Choice>
        </span>
      )}
    </>
  );
}

const TAG_HINTS = {
  corrupted: "no currency can modify it",
  mirrored: "a mirrored copy cannot be modified",
  fractured: "a Fracturing Orb can't be used on this item",
  crafted: "one crafted mod per item",
  desecrated: "one desecrated mod per item",
  unrevealed: "reveal at the Well of Souls",
  timeLost: "Ancient liquids only",
} as const;

function Tags({ s }: { s: ItemStateView }) {
  const tags: Array<[string, string, string]> = [];
  if (s.corrupted) tags.push(["corrupted", "text-red-400 border-red-900", TAG_HINTS.corrupted]);
  if (s.mirrored) tags.push(["mirrored", "text-sky-300 border-sky-900", TAG_HINTS.mirrored]);
  if (s.slots.fractured > 0) tags.push(["fractured", `${MOD_TONE.fractured} border-[#4d4430]`, TAG_HINTS.fractured]);
  if (s.slots.crafted > 0) tags.push([`crafted ${s.slots.crafted}/${s.craftedCap}`, `${MOD_TONE.crafted} border-indigo-900`, TAG_HINTS.crafted]);
  if (s.slots.desecrated > 0) tags.push([`desecrated ${s.slots.desecrated}/1`, `${MOD_TONE.desecrated} border-purple-900`, TAG_HINTS.desecrated]);
  if (s.slots.unrevealed > 0) tags.push(["unrevealed", `${MOD_TONE.desecrated} border-purple-900`, TAG_HINTS.unrevealed]);
  if (s.timeLost) tags.push(["Time-Lost", "text-neutral-300 border-neutral-700", TAG_HINTS.timeLost]);
  if (tags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map(([label, cls, hint]) => (
        <span key={label} title={hint} className={`rounded border px-1.5 py-0.5 text-xs uppercase tracking-wider ${cls}`}>
          {label}
        </span>
      ))}
    </div>
  );
}

/** What the pasted item IS, in the game's own window, with every mod and open slot tappable. */
export function ItemIntentCard({ r, choice }: { r: CraftMovesResponse; choice: ItemChoice }) {
  const [openRow, setOpenRow] = useState<string | null>(null);
  const toggle = (id: string): void => setOpenRow((current) => (current === id ? null : id));
  const lines = new Map(modLines(r.state).map((l) => [l.key, l]));
  const interact: ItemInteraction = {
    line: (line, content) => {
      const mod = lines.get(line.key);
      if (!mod) throw new Error(`item window drew an unknown line "${line.key}"`);
      return <ModRow mod={mod} locked={r.locked} open={openRow === mod.key} onToggle={() => toggle(mod.key)} choice={choice} content={content} />;
    },
    slot: (side, index, content) => {
      const id = `${side}-${index}`;
      return <SlotRow side={side} locked={r.locked} open={openRow === id} onToggle={() => toggle(id)} choice={choice} content={content} />;
    },
  };
  return (
    <section aria-label="your item" className="space-y-2">
      <ItemWindow item={pastedItemView(r.state, r.header)} interact={interact} />
      <Tags s={r.state} />
      {r.state.flags.length > 0 && (
        <ul className="space-y-0.5 text-xs text-amber-500">
          {r.state.flags.map((f) => (
            <li key={f.code + f.message}>{f.message}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
