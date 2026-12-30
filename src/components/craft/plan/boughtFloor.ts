import type { DocMod, PlanDocument } from "../../../core/craft/engine/planDocument";
import { chosenStart } from "./answerModel";

/**
 * A bought base is searched for "at least N%", but the engine describes the mod by its whole tier
 * range. A buyer needs the one number he searches for, so the range moves into a tooltip.
 */
export interface BoughtFloor {
  /** The engine's short name of the mod the minimum belongs to. */
  label: string;
  min: number;
  /** Set for the item as bought, where the minimum holds even across several tiers. */
  onBought?: boolean;
}

const RANGE = /^\((\d+)-(\d+)\)%/;

/** Read from the start whose steps are shown; a document without the field keeps the range. */
export function boughtFloor(doc: PlanDocument): BoughtFloor | null {
  for (const mod of chosenStart(doc)?.item.mods ?? []) {
    if (mod.kind === "mod" && mod.boughtMinimum !== undefined) return { label: mod.label, min: mod.boughtMinimum };
  }
  return null;
}

export interface Floored {
  text: string;
  /** The same mod's short name with the one number. */
  label: string;
  hint: string;
}

/** The mod as the buyer searches for it, or null when the floor is not about this mod. */
export function floored(mod: DocMod, floor: BoughtFloor | null | undefined): Floored | null {
  // later in the craft an orb can replace a mod of several tiers with any of them, below the minimum too
  if (!floor || mod.kind !== "mod" || mod.label !== floor.label || (mod.options.length > 1 && !floor.onBought)) return null;
  const ranges = mod.options.map((o) => RANGE.exec(o.text));
  const [first] = mod.options;
  if (!first || ranges.some((r) => r === null)) return null;
  const low = Math.min(...ranges.map((r) => Number(r![1])));
  const high = Math.max(...ranges.map((r) => Number(r![2])));
  if (floor.min > high) return null;
  return {
    text: first.text.replace(RANGE, `${floor.min}%+`),
    label: mod.label.replace(/^\d+(-\d+)?%\+?/, `${floor.min}%+`),
    hint: mod.options.length === 1 ? `The tier rolls ${low}-${high}%` : `The mod rolls ${low}-${high}% across the tiers that count`,
  };
}
