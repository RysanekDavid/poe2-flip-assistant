"use client";

import { useId } from "react";
import { Flame } from "lucide-react";
import { z } from "zod/v3";
import type { HotInfo } from "../../core/craftDemand/hot";
import { useNavMode } from "../shell/NavModeProvider";
import { usePersistedChoice } from "../ui/usePersistedChoice";

/** The picker that narrows the recipe list to what is hot for one class. */

const classSchema = z.string().nullable();

/** The class is remembered per account; one the data no longer knows counts as "any". */
export function useHotClass(info: HotInfo | null): [string | null, (next: string | null) => void] {
  const [stored, setStored] = usePersistedChoice<string | null>(`craft-class:${useNavMode().me.id}`, classSchema, null);
  return [stored !== null && info?.classes.includes(stored) ? stored : null, setStored];
}

export function HotClassPicker({ info, picked, onPick }: { info: HotInfo; picked: string | null; onPick: (next: string | null) => void }) {
  const id = useId();
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-sm text-neutral-300" title={`From what level ${info.minLevel}+ characters wear in ${info.league}, read until ${info.to} (poe.ninja builds)`}>
      <label htmlFor={id} className="inline-flex items-center gap-1.5">
        <Flame aria-hidden className="h-4 w-4 text-orange-300" />
        Hot items for
      </label>
      <select id={id} value={picked ?? ""} onChange={(e) => onPick(e.target.value || null)} className="h-8 rounded-md border border-line bg-neutral-950 px-2 text-sm text-neutral-100">
        <option value="">any class</option>
        {info.classes.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    </span>
  );
}
