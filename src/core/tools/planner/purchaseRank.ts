import { AUG_TIERS, mat, TRANSMUTE_FOR_AUG, usableTier } from "./methodKit";
import { addOdds } from "./odds";
import { rankPrice, WHITE_BASE_RANK_DIV } from "./rank";
import type { BoughtStart, PlanCtx, PlanState } from "./types";

/**
 * Ranking-only price of a base the planner itself picks to buy: what its seller has to spend to make
 * it. Without one every candidate base would rank as free, and the planner would always "buy" the one
 * with the most work already done, however rare. The plan reports it as `assumedDiv` ("planned as if the
 * base costs about X") and it never enters a total: the player types the real price.
 */

const EMPTY_MAGIC: PlanState = { rarity: "Magic", affixes: [], quality: 0, catalyst: null };
/** A Fracturing Orb needs four mods and picks one of them. */
const FRACTURE_ODDS = 1 / 4;
/** At about the same price, buying the fractured base beats fracturing four yourself (our judgement). */
const READY_MADE = 0.9;

/** Cheapest expected spend on white bases until a magic item holds every one of `refs` (one per side at most). */
function magicRollCost(ctx: PlanCtx, refs: readonly number[]): number {
  const costs = AUG_TIERS.filter((t) => usableTier(ctx, t)).map((aug) => {
    const p = refs.reduce((acc, ref) => {
      const odds = addOdds(ctx, EMPTY_MAGIC, { sides: [ctx.targets[ref]!.side], floor: aug.floor, catalyst: null, quality: 0, junkAfter: 0 }, [ref]);
      return acc * (odds.p.get(ref) ?? 0);
    }, 1);
    const tryCost = rankPrice(ctx, mat(TRANSMUTE_FOR_AUG[aug.rule]!.key).id) + rankPrice(ctx, mat(aug.key).id) + WHITE_BASE_RANK_DIV;
    return p > 0 ? tryCost / p : Infinity;
  });
  return Math.min(...costs);
}

export function purchaseRankDiv(ctx: PlanCtx, bought: BoughtStart): number {
  const roll = magicRollCost(ctx, bought.carried.map((c) => c.ref));
  if (bought.rarity === "Magic") return roll;
  // regal and exalts to four mods are small change next to the misses of the fracture itself
  return ((roll + rankPrice(ctx, mat("fracturing").id)) / FRACTURE_ODDS) * READY_MADE;
}
