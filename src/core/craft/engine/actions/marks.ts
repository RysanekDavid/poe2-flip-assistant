import { MARK_ITEMS } from "../ruleOptions";
import { craftedCount, isCrafted, isMark, isUnrevealed, lockedCount, markCount, markToken, openSides, removable, removeSlot, replaceSlot, slotInfo, type SlotRef } from "../state";
import type { EngineState } from "../types";
import { addRandom, ifPossible, then, use, type ActionCtx, type Generator, type Outcome } from "./kit";

/**
 * Forgemarks and the Reforging Bench, and the runes crafting uses. A mark replaces a mod the crafter
 * chooses and holds its slot; the bench then turns every mark into a random fractured mod at once.
 * An item with a fractured mod takes no mark, so there is one reforge per item and it follows from
 * the locks, not from a counter. `reforged` is kept in the state for the page and the tests.
 */

const mark: Generator = (ctx, s) => {
  if (s.rarity !== "R" || lockedCount(s) > 0 || markCount(s) >= ctx.scope.maxMarks) return [];
  // crafted: open question; unrevealed: never shown; both stay out until somebody shows it
  const refs = removable(s).filter((r) => !isMark(r.token) && !isUnrevealed(r.token) && !isCrafted(r.token));
  const distinct = refs.filter((r, i) => refs.findIndex((x) => x.side === r.side && x.token === r.token) === i);
  const { ilvl } = ctx.target.spec;
  return MARK_ITEMS.filter((m) => ilvl >= m.minIlvl && ilvl <= m.maxIlvl).flatMap((m) =>
    distinct.flatMap((r) => ifPossible("mark", `mark.${m.floor}.${r.side}.${r.token}`, m.label, [use(m.id, m.label)], [{ p: 1, state: replaceSlot(s, r, markToken(m.floor)) }])),
  );
};

/** Every mark at once, one after the other, so two marks can't bring the same family. */
const reforge: Generator = (ctx, s) => {
  const marks = removable(s).filter((r) => isMark(r.token));
  if (marks.length === 0 || lockedCount(s) > 0) return [];
  // take the marks off from the highest index down, so the remaining references stay valid
  const bare = [...marks].sort((a, b) => b.index - a.index).reduce((x, r) => removeSlot(x, r), s);
  const outcomes = marks.reduce<readonly Outcome[]>((acc, r) => then(acc, (x) => revealMark(ctx, x, r)), [{ p: 1, state: { ...bare, reforged: true } }]);
  return ifPossible("reforge", "reforge", "Reforging Bench", [], outcomes);
};

function revealMark(ctx: ActionCtx, s: EngineState, r: SlotRef): readonly Outcome[] {
  const i = slotInfo(r.token);
  if (i.kind !== "mark") throw new Error(`craft engine: ${r.token} is not a mark`);
  return addRandom(ctx, s, ctx.rules.reforgeSide === "same" ? [r.side] : openSides(s), i.floor, true);
}

const ARTIFICER = use("artificers", "Artificer's Orb");

/** Is there a Perfect Essence or alloy to use the extra crafted slot on right now? */
const secondWrite = (ctx: ActionCtx, s: EngineState): boolean => ctx.writes.some((w) => w.kind !== "greater" && !ctx.pool.mayConflict(s, w.groups));

/**
 * Socket-bound runes. Astrid's Creativity is offered only once its extra crafted slot is needed:
 * it changes nothing else, so waiting for a crafted mod to stand in the way never costs anything.
 * Serle's Triumph is offered at any time: with a fourth slot open one orb can add two suffixes, or a
 * bone finds room, before the other three are full.
 */
const runes: Generator = (ctx, s) => {
  if (s.rarity !== "R" || s.sockets < 1) return [];
  const astrid = s.craftedCap === 1 && craftedCount(s) === 1 && secondWrite(ctx, s)
    ? ifPossible("socket", "socket.astrid", "Astrid's Creativity", [use("astrids-creativity", "Astrid's Creativity"), ARTIFICER], [{ p: 1, state: { ...s, craftedCap: 2, sockets: s.sockets - 1 } }])
    : [];
  const serle = s.maxSuffix === 3
    ? ifPossible("socket", "socket.serle", "Serle's Triumph", [use("serles-triumph", "Serle's Triumph"), ARTIFICER], [{ p: 1, state: { ...s, maxSuffix: 4, sockets: s.sockets - 1 } }])
    : [];
  return [...astrid, ...serle];
};

export const MARK_ACTIONS: Generator = (ctx: ActionCtx, s: EngineState) => [...mark(ctx, s), ...reforge(ctx, s), ...runes(ctx, s)];
