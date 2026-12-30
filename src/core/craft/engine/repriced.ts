import type { Edge, Graph } from "./graph";
import { NEXT_TO_NOTHING } from "./graph";
import { amountOf, assumedPrice, costOf, type MaterialPrices, type QuoteEnd } from "./prices";
import type { MaterialUse } from "./types";

/** The same graph at other material prices: what can happen to an item does not depend on them. */

/** Every price at one end of its range. */
export const atEnd = (prices: MaterialPrices, end: QuoteEnd): MaterialPrices => ({
  quote: (id) => {
    const q = prices.quote(id);
    const amount = amountOf(q, end);
    return amount == null || q.status === "unknown" ? q : assumedPrice(amount, `${end} end of: ${q.reason}`);
  },
});

/** `prices` must price every material the graph's actions use. */
export function repriced(graph: Graph, prices: MaterialPrices): Graph {
  const made = new Map<string, number>();
  const costFor = (key: string, materials: readonly MaterialUse[]): number => {
    const seen = made.get(key);
    if (seen !== undefined) return seen;
    const { known, unknown } = costOf(prices, materials);
    if (unknown.length > 0) throw new Error(`craft engine: no price for ${unknown.join(", ")}`);
    const cost = Math.max(known, NEXT_TO_NOTHING);
    made.set(key, cost);
    return cost;
  };
  const priced = (e: Edge): Edge => {
    const { id, materials, reroll: again } = e.action;
    const cost = materials.length > 0 ? costFor(id, materials) : e.cost;
    const reroll = e.reroll != null && again ? costFor(`${id} again`, again) : e.reroll;
    return cost === e.cost && reroll === e.reroll ? e : { ...e, cost, reroll };
  };
  // most items never see the material: their lists are kept, a large graph has millions of them
  const all = (list: readonly Edge[]): readonly Edge[] => {
    const made = list.map(priced);
    return made.every((e, i) => e === list[i]) ? list : made;
  };
  return { ...graph, edges: graph.edges.map(all) };
}
