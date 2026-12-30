/**
 * One scored decision, whichever way it was judged. "Agree" is the only success: the same action, or a
 * real tie. That the engine reckons its own move cheaper is a difference like any other, because the
 * reckoning uses the engine's own odds, goal and prices.
 */

export type Verdict =
  | { kind: "agree"; how: "same action" | "tie" }
  | { kind: "differ"; why: string }
  /** Nothing to choose, or nothing the case says about the choice: listed, never counted. */
  | { kind: "forced"; why: string }
  | { kind: "unscorable"; why: string };

export interface Choice {
  id: string;
  label: string;
}

export interface Compared {
  /** Cost to finish (cost, base) or what the item is worth (sale), by the engine's reckoning. */
  engine: number;
  expert: number;
  /** What the expert's move gives up against the engine's. Below 0 the expert's is the better one. */
  gap: number;
}

export type Stage = "white" | "magic" | "rare" | "base";

export interface Row {
  n: number;
  by: "cost" | "sale" | "base";
  verdict: Verdict;
  item: string | null;
  stage: Stage | null;
  engine: Choice | null;
  expert: { text: string; id: string | null; reason: string | null };
  compared: Compared | null;
  notes: readonly string[];
  /** Why the game would refuse the engine's move on this item. */
  illegal: string | null;
  /** Prices of the case behind the comparison; the rest are today's. */
  stated: readonly string[];
  assumed: readonly string[];
}

type Blank = Pick<Row, "n" | "by" | "verdict" | "expert">;

export const row = (made: Blank & Partial<Row>): Row => ({ item: null, stage: null, engine: null, compared: null, notes: [], illegal: null, stated: [], assumed: [], ...made });

/** One verdict for all readings of an item: where they disagree, the case does not say enough. */
export function together<T extends Pick<Row, "verdict" | "compared">>(all: readonly T[]): { verdict: Verdict; compared: Compared | null; from: T; at: number } {
  const [first] = all as readonly [T, ...T[]];
  const take = (x: T): { verdict: Verdict; compared: Compared | null; from: T; at: number } => ({ verdict: x.verdict, compared: x.compared, from: x, at: all.indexOf(x) });
  const refused = all.find((x) => x.verdict.kind === "unscorable");
  if (refused) return take(refused);
  if (all.some((x) => x.verdict.kind !== first.verdict.kind)) return { ...take(first), compared: null, verdict: { kind: "unscorable", why: "the case leaves open how the item looks, and the answer depends on it" } };
  // the reading least kind to the engine
  const rank = (x: T): number => (x.verdict.kind === "agree" && x.verdict.how === "tie" ? 1 : x.verdict.kind === "differ" ? Math.abs(x.compared?.gap ?? 0) : 0);
  return take(all.reduce((a, b) => (rank(b) > rank(a) ? b : a)));
}
