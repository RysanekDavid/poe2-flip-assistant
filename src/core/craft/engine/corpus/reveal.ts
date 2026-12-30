import type { Edge, Graph } from "../graph";
import type { Solution } from "../solve";
import { actionValue, bitsOf, rerollValue } from "../solve";
import { isTie } from "./rules";
import type { Choice, Compared, Verdict } from "./row";

/**
 * Two choices: revealing what a bone left now, before anything else is done to the item, and paying for
 * a second set. The case never says what the first set held, so the second one is compared as the choice
 * made before it, ready to reroll or not, and only where the case says which. Then the first choice is
 * all there is to compare, unless nothing else could be done.
 */

export interface Reroll {
  /** Share of first sets the engine's plan would throw away. */
  share: number;
  /** What the item is worth with that option and without it. */
  withIt: number;
  without: number;
  /** The plan has no other move on this item. */
  alone: boolean;
}

export function rerollAt(graph: Graph, sol: Solution, state: number): Reroll | null {
  const edge = graph.edges[state]!.find((e) => e.action.id === "reveal");
  if (!edge?.masks) return null;
  const again = rerollValue(edge, sol.value, sol.rate);
  const worstOf = (mask: number): number => Math.max(...bitsOf(mask).map((b) => sol.value[edge.next[b]!]!));
  const share = edge.masks.reduce((n, mask, i) => (again > worstOf(mask) ? n + edge.p[i]! : n), 0);
  const value = (e: Edge): number => actionValue(e, sol.value, state, sol.rate);
  return { share, withIt: value(edge), without: value({ ...edge, reroll: null }), alone: graph.edges[state]!.length === 1 };
}

export interface Judged {
  verdict: Verdict;
  compared: Compared | null;
  engine: Choice;
  expertId: string;
  notes: readonly string[];
}

const percent = (share: number): string => `${Math.round(share * 100)}%`;

/** `amount` turns a value into what is compared: itself for sale prices, its negative for costs. */
export function judgeReroll(r: Reroll, expert: boolean | null, amount: (value: number) => number): Judged {
  const [withIt, without] = [amount(r.withIt), amount(r.without)];
  const gain = r.withIt - r.without;
  const matters = !isTie(withIt, without);
  const engine: Choice = matters ? { id: "reveal+reroll", label: `reveal, rerolling a bad first set (${percent(r.share)} of sets)` }
    : r.share === 0 ? { id: "reveal", label: "reveal without a reroll" } : { id: "reveal", label: "reveal; a reroll or not is as good" };
  const made = (verdict: Verdict, compared: Compared | null): Judged => ({ verdict, compared, engine, expertId: expert ? "reveal+reroll" : "reveal", notes: [] });
  if (expert == null) {
    const plain = { engine: { id: "reveal", label: "reveal" }, expertId: "reveal", notes: ["the case does not say whether a reroll was open: only revealing now is compared"] };
    return r.alone ? { ...plain, verdict: { kind: "forced", why: "the reveal is the only move, and the case does not say whether a reroll was open" }, compared: null }
      : { ...plain, verdict: { kind: "agree", how: "same action" }, compared: { engine: withIt, expert: withIt, gap: 0 } };
  }
  const agree = (how: "same action" | "tie", value: number): Judged => made({ kind: "agree", how }, { engine: withIt, expert: value, gap: 0 });
  if (expert) {
    if (r.share === 0) return made({ kind: "differ", why: "the engine never rerolls here, the expert does" }, null);
    return agree(matters ? "same action" : "tie", withIt);
  }
  if (r.share === 0) return agree("same action", without);
  return matters ? made({ kind: "differ", why: `the engine would reroll a bad first set, the expert takes it` }, { engine: withIt, expert: without, gap: gain }) : agree("tie", without);
}
