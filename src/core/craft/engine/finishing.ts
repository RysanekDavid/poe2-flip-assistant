import type { Graph } from "./graph";
import { fillSockets, type SalePrep, type SocketFill, type Valuer } from "./prices";
import type { RestartSolution } from "./restart";

/**
 * What still goes into an item when nothing is crafted any more: everything its price counts on before a
 * sale, runes for the free sockets of one the player keeps. Null where the plan crafts on or lets it go.
 */
export function lastTouch(graph: Graph, { policy, exits }: RestartSolution, valueOf: Valuer, runes: SocketFill | undefined, s: number): SalePrep | null {
  if (policy[s]! >= 0) return null;
  const state = graph.states[s]!;
  if (exits[s]!.kind === "sell") return valueOf(state).prep?.() ?? null;
  const sockets = exits[s]!.kind === "use" && runes ? fillSockets(runes, state.sockets) : null;
  return sockets && { ...sockets, sockets, rolls: [] };
}
