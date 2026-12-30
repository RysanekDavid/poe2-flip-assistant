import type { Edge } from "./graph";
import { amountOf, type MaterialPrices } from "./prices";
import type { Remark } from "./remarks";
import { describeItem, div, pct } from "./report";
import { actionValue } from "./solve";
import type { CraftPlan } from "./verdict";

/**
 * Where the strongest orb of a kind is worth its price. The steps show it where the plan uses one; where it
 * never does, a player who sees others use it should learn how far off it is, not just that it is missing.
 */

const KINDS = [{ kind: "exalt", orb: "a Perfect Exalted Orb" }, { kind: "regal", orb: "a Perfect Regal Orb" }, { kind: "chaos", orb: "a Perfect Chaos Orb" }] as const;

export interface PerfectUse {
  item: string;
  /** Share of bases that come to this item. */
  share: number;
  /** What the orb gains over the best other choice; below 0 where it is not worth it. */
  gain: number;
  /** How much cheaper the orb must be before it is as good as the best other choice; below 0 where it is better already. */
  short: number;
}

/** Chance that using it changes nothing, so that the orb is paid for again. */
const stayOf = (e: Edge, i: number): number => (e.masks ? 0 : e.next.reduce((n, to, k) => (to === i ? n + e.p[k]! : n), 0));

/** Items the plan's bases pass through on which the orb could be used, the nearest to paying first. */
export function perfectUses({ best, stats }: Pick<CraftPlan, "best" | "stats">, kind: string): PerfectUse[] {
  if (!best || !stats) return [];
  const { world: { graph, ctx }, solution: sol } = best;
  const isIt = (e: Edge): boolean => e.action.id === `${kind}.perfect` || e.action.id.startsWith(`${kind}.perfect+`);
  return [...stats.visits].flatMap(([i, share]): PerfectUse[] => {
    const valueOf = (e: Edge): number => actionValue(e, sol.value, i, sol.rate);
    const [mine, others] = [graph.edges[i]!.filter(isIt), graph.edges[i]!.filter((e) => !isIt(e))];
    if (mine.length === 0) return [];
    const next = Math.max(sol.exits[i]!.value, ...others.map(valueOf));
    const gain = Math.max(...mine.map(valueOf)) - next;
    return [{ item: describeItem(ctx.target, graph.states[i]!), share, gain, short: Math.min(...mine.map((e) => (next - valueOf(e)) * (1 - stayOf(e, i)))) }];
  }).sort((a, b) => a.short - b.short);
}

/** Items fewer bases than this come to are not worth naming. */
const SELDOM = 0.005;
/** How many places are named. */
const PLACES = 3;
const NOTHING = 1e-4;

function priceOf({ best, stats }: Pick<CraftPlan, "best" | "stats">, prices: MaterialPrices, kind: string): number | null {
  for (const i of best && stats ? stats.visits.keys() : []) {
    const use = best!.world.graph.edges[i]!.find((e) => e.action.id === `${kind}.perfect`);
    if (use) return amountOf(prices.quote(use.action.materials[0]!.id));
  }
  return null;
}

/** One remark per kind of orb the plan could use and somebody priced. */
export function perfectText(plan: Pick<CraftPlan, "best" | "stats">, prices: MaterialPrices): Remark[] {
  return KINDS.flatMap(({ kind, orb }) => {
    const price = priceOf(plan, prices, kind);
    const uses = perfectUses(plan, kind);
    const near = uses.find((u) => u.share >= SELDOM);
    if (price == null || !near) return [];
    // the places a player is likeliest to come to first
    const pays = uses.filter((u) => u.gain > NOTHING).sort((a, b) => b.share - a.share);
    const name = `${orb[0]!.toUpperCase()}${orb.slice(1)}`;
    if (pays.length > 0) return [{ plain: `${name} (${div(price)}) pays in this plan: the steps show where.`, text: `${name} (${div(price)}) pays on: ${pays.slice(0, PLACES).map((u) => `${u.item} (${pct(u.share)} of attempts, ${div(u.gain)} better than the next best choice)`).join("; ")}${pays.length > PLACES ? `; and ${pays.length - PLACES} more` : ""}.` }];
    const upTo = price - near.short;
    return [{
      plain: `The plan never uses ${orb}${upTo > NOTHING ? `: at ${div(price)} it is too dear. It would pay below about ${div(upTo)}.` : ". It would not help even for free."}`,
      text: `The plan never uses ${orb}, at ${div(price)}. It comes closest on this item: ${near.item}. There it ${upTo > NOTHING ? `would pay below about ${div(upTo)}` : "would not pay even for nothing"}.`,
    }];
  });
}
