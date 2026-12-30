import type { AffixSide } from "../../../tools/craftmoves/catalog";
import { legalActions, type ActionCtx } from "../actions";
import { isWanted } from "../compile";
import { amountOf, type MaterialPrices } from "../prices";
import { isCrafted, isFull, isUnrevealed, openOn, otherSide, removable, slotInfo } from "../state";
import type { EngineAction, EngineState } from "../types";
import type { ArmedOmen, ExpertMove } from "./expertAction";
import type { ReplayedMod } from "./replay";
import type { CaseDecision } from "./schema";

/**
 * Finds the engine's version of what the expert did. An omen counts: it is either part of the action
 * found, or it changes nothing on this item and is paid for all the same. Anything else can't be
 * compared, and is reported as such instead of being matched to something similar.
 */

export type Match =
  | { kind: "found"; action: EngineAction; /** Paid for omens without an effect. */ wasted: number }
  /** The rules or the engine's search leave no such action on this item. */
  | { kind: "missing"; id: string; why: string }
  | { kind: "unclear"; why: string };

type Use = Extract<ExpertMove, { kind: "action" }>;

export interface MatchInput {
  /** Everything the rules allow, not only what the engine's own search tries. */
  ctx: ActionCtx;
  prices: MaterialPrices;
  state: EngineState;
  mods: readonly ReplayedMod[];
  decision: CaseDecision;
  /** Scoring on a goal needs no price for what an action writes; an unwanted mod is judged as one. */
  anyWrite?: boolean;
}

const withOmens = (id: string, omens: readonly ArmedOmen[]): string =>
  id === "annul.plain" ? (omens[0] ? `annul.${omens[0].key}` : id) : [id, ...omens.map((o) => o.key)].join("+");

const SIDE_OF: Readonly<Record<string, AffixSide>> = { sinistral: "prefix", dextral: "suffix" };

/** Is this omen without effect here, because the action can't do anything else anyway? */
function changesNothing({ ctx, state: s }: MatchInput, id: string, key: string, sides: readonly AffixSide[]): boolean {
  const verb = id.split(".")[0]!;
  if (key === "two") return sides.reduce((n, x) => n + openOn(s, x), 0) < 2;
  if (key === "whittling") return removable(s).length < 2;
  const side = SIDE_OF[key];
  // Omen of Light or a lich the engine does not offer: it would have done something else
  if (!side) return false;
  const nothingElse = (free: boolean): boolean => (free ? openOn(s, otherSide(side)) === 0 && openOn(s, side) > 0 : removable(s, otherSide(side)).length === 0);
  if (verb === "exalt") return nothingElse(true);
  if (verb === "bone") return nothingElse(!isFull(s));
  if (verb !== "write") return nothingElse(false);
  // a full side always gives up one of its own mods
  return nothingElse(false) || ctx.target.writes.some((w) => id === `write.${w.itemId}` && w.side === side && openOn(s, side) === 0);
}

/** The mod a mark goes on: the one the case calls dead on that side, or the only one it can be. */
function markedId(i: MatchInput, id: string): string | { why: string } {
  const { side } = i.decision.action;
  if (side == null) return { why: "the case does not say which mod gets the mark" };
  const free = removable(i.state, side).map((r) => r.token).filter((t) => !isCrafted(t) && !isUnrevealed(t));
  const dead = i.mods.filter((m) => m.side === side && m.wanted === false && free.includes(m.token)).map((m) => m.token);
  const distinct = [...new Set(dead.length > 0 ? dead : free)];
  if (distinct.length !== 1) return { why: distinct.length === 0 ? `no ${side} here can take a mark` : "the case does not say which mod gets the mark" };
  return `${id}.${side}.${distinct[0]}`;
}

/** Does the action write a mod the target knows no price for? */
function unpricedWrite({ ctx }: MatchInput, id: string): boolean {
  const priced = (classId: string): boolean => isWanted(ctx.target.classes.get(classId)!);
  // the extra crafted slot is worth what can be written into it
  if (id === "socket.astrid") return !ctx.target.writes.some((w) => w.kind !== "greater" && priced(w.classId));
  const w = ctx.target.writes.find((x) => id === `essence.${x.itemId}` || id === `write.${x.itemId}`);
  return w != null && !priced(w.classId);
}

/** Subsets of the omens, the largest first: the engine leaves out an omen that changes nothing. */
const subsets = (omens: readonly ArmedOmen[]): ArmedOmen[][] =>
  Array.from({ length: 2 ** omens.length }, (_, mask) => omens.filter((_o, k) => mask & (1 << k))).sort((a, b) => b.length - a.length);

export function matchMove(i: MatchInput, use: Use): Match {
  if (!i.anyWrite && unpricedWrite(i, use.id)) return { kind: "unclear", why: "the action adds a mod nobody has priced" };
  const id = use.id.startsWith("mark.") ? markedId(i, use.id) : use.id;
  if (typeof id !== "string") return { kind: "unclear", why: id.why };
  const legal = legalActions(i.ctx, i.state);
  const sides = use.omens.flatMap((o) => (SIDE_OF[o.key] ? [SIDE_OF[o.key]!] : []));
  const landing: readonly AffixSide[] = sides.length > 0 ? sides : ["prefix", "suffix"];
  for (const kept of subsets(use.omens)) {
    const action = legal.find((a) => a.id === withOmens(id, kept));
    if (!action) continue;
    const dropped = use.omens.filter((o) => !kept.includes(o));
    if (!dropped.every((o) => changesNothing(i, id, o.key, landing))) continue;
    const paid = dropped.map((o) => amountOf(i.prices.quote(o.materialId)));
    if (paid.some((x) => x == null)) return { kind: "unclear", why: "an omen of the expert's action has no price" };
    return { kind: "found", action, wasted: paid.reduce<number>((n, x) => n + x!, 0) };
  }
  if (use.omens.length > 0 && legal.some((a) => a.id === id)) return { kind: "unclear", why: `the engine has no such use of ${use.omens.map((o) => o.materialId).join(" and ")} on this item` };
  return { kind: "missing", id, why: "not legal on the item as described" };
}

/** Mods the expert wants and the target has no price for: what such an item sells for is unknown. */
export const unpricedWanted = ({ ctx, mods }: Pick<MatchInput, "ctx" | "mods">): string[] =>
  mods.flatMap((m) => {
    const slot = slotInfo(m.token);
    return m.wanted === true && slot.kind === "mod" && !isWanted(ctx.target.classes.get(slot.classId)!) ? [m.text] : [];
  });
