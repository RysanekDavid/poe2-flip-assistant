import type { Band, MaterialUse, Move, PlanCtx } from "./types";

/** The search's edge cost (search.ts), shared with methods that pick between equivalent variants before building them. */

export const RISK_LAMBDA = 0.25;
/**
 * Ranking-only stand-in for a material with no live price (never shown: totals with an unpriced
 * material are null). Above every material price we have seen, so an unpriced route is ranked last.
 */
export const UNPRICED_RANK_DIV = 10;

/**
 * Ranking-only stand-in for one white base (never shown; the plan reports how many it uses instead).
 * No price source covers white bases, and free would make "just take the next base" win at any count.
 * ~15 Exalted Orbs is our guess at the dear end of ordinary item-level-82 bases, unverified.
 */
export const WHITE_BASE_RANK_DIV = 0.02;
/**
 * White bases one plan may use before it stops being advice: each has to be picked up or bought one
 * by one (our judgement, no source counts them: a top-tier magic roll for each of a fracture's four
 * bases, ~310, is a craft people do). Past it every further base ranks like the Orb of
 * Annulment it saves, so a repair wins where one exists and the plan never dead-ends where none does.
 */
export const WHITE_BASE_LIMIT = 400;
const EXCESS_BASE_RANK_DIV = 0.5;
export const excessBaseCost = (bases: number, limit: number = WHITE_BASE_LIMIT): number => Math.max(0, bases - limit) * EXCESS_BASE_RANK_DIV;

/** One unit of a material as rankCost prices it. */
export const rankPrice = (ctx: PlanCtx, id: string): number => ctx.priceOf(id) ?? UNPRICED_RANK_DIV;

/** Expected Divine and its dear end, kept apart: a restart divides each by its own end of the odds. */
export interface RankSpend {
  point: number;
  high: number;
}

export const blend = (s: RankSpend): number => s.point + RISK_LAMBDA * (s.high - s.point);

export function moveSpend(move: { uses: readonly MaterialUse[]; bases?: Band }, ctx: PlanCtx): RankSpend {
  let point = (move.bases?.point ?? 0) * WHITE_BASE_RANK_DIV;
  let high = (move.bases?.high ?? 0) * WHITE_BASE_RANK_DIV;
  for (const u of move.uses) {
    const price = rankPrice(ctx, u.mat.id);
    point += u.qty.point * price;
    high += u.qty.high * price;
  }
  return { point, high };
}

/** Expected Divine (point) + λ·(dear end − point) of a macro's material uses. */
export const rankCost = (move: { uses: readonly MaterialUse[]; bases?: Band }, ctx: PlanCtx): number => blend(moveSpend(move, ctx));

/**
 * A start's spend counts its base too, at the player's price when known: every later restart buys it
 * again. `purchase` = the stand-in for a base the planner picked itself (purchaseRank.ts): the player's
 * price was typed without knowing which base that is, so it never makes a harder base rank as cheap.
 */
export function startSpend(move: Move, ctx: PlanCtx, purchase: number): RankSpend {
  const base = ctx.start.kind === "bought" ? Math.max(ctx.start.askDiv ?? 0, purchase) : WHITE_BASE_RANK_DIV;
  const s = moveSpend(move, ctx);
  return { point: s.point + base, high: s.high + base };
}
