import type { Write } from "../compile";
import { addSlot, craftedCount, modToken, openOn, removable } from "../state";
import type { EngineAction, EngineState, MaterialUse } from "../types";
import { ifPossible, removeEvenly, SIDE_OMENS, then, use, type ActionCtx, type Generator } from "./kit";

/**
 * Essences and alloys: a guaranteed, crafted modifier on a fixed side. The side a Perfect Essence or
 * alloy REMOVES from is not fixed: any unlocked mod while its own side has room, only that side when
 * it is full, and a Crystallisation omen names the side (KB §7, correction of 2026-12-29).
 */

/** One crafted modifier per item, two with Astrid's Creativity. A further one is refused, not swapped. */
const hasCraftedRoom = (s: EngineState): boolean => craftedCount(s) < s.craftedCap;

const write = (s: EngineState, w: Write): EngineState => addSlot(s, w.side, modToken(w.classId, { crafted: true }));

function greater(s: EngineState, w: Write): EngineAction[] {
  if (s.rarity !== "M") return [];
  return ifPossible("essence", `essence.${w.itemId}`, w.label, [use(w.itemId, w.label)], [{ p: 1, state: write({ ...s, rarity: "R" }, w) }]);
}

function replacing(s: EngineState, w: Write): EngineAction[] {
  if (s.rarity !== "R") return [];
  const kind = w.kind === "alloy" ? "alloy" : "perfect-essence";
  const full = openOn(s, w.side) === 0;
  const own = removable(s, w.side);
  const any = full ? own : removable(s);
  const base: MaterialUse[] = [use(w.itemId, w.label)];
  const plain = any.length === 0 ? [] : ifPossible(kind, `write.${w.itemId}`, w.label, base, then(removeEvenly(s, any), (x) => [{ p: 1, state: write(x, w) }]));
  // the omen only matters while the own side has room; naming the other side of a full one is refused
  const steered = full ? [] : SIDE_OMENS.flatMap((o) => {
    const refs = removable(s, o.side);
    if (refs.length === 0 || refs.length === any.length) return [];
    const omen = use(`omen-of-${o.key}-crystallisation`, `Omen of ${o.key === "dextral" ? "Dextral" : "Sinistral"} Crystallisation`);
    return ifPossible(kind, `write.${w.itemId}+${o.key}`, w.label, [...base, omen], then(removeEvenly(s, refs), (x) => [{ p: 1, state: write(x, w) }]));
  });
  return [...plain, ...steered];
}

export const WRITE_ACTIONS: Generator = (ctx: ActionCtx, s: EngineState) => {
  if (s.rarity === "N" || !hasCraftedRoom(s)) return [];
  return ctx.writes.flatMap((w) => {
    if (ctx.pool.mayConflict(s, w.groups)) return [];
    return w.kind === "greater" ? greater(s, w) : replacing(s, w);
  });
};
