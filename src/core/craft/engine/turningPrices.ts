import { changeOf, type CloseCall } from "./closeCalls";
import type { PlanInput, Route, Worlds } from "./plan";
import { amountOf, assumedPrice, type MaterialPrices } from "./prices";
import { repriced } from "./repriced";

/**
 * At what price of one material the answer changes, found by solving the whole plan again at other
 * prices. Nothing less will do: the choice a material is weighed against uses it later on as well.
 */

export interface Turn extends Pick<CloseCall, "changes" | "start" | "first" | "turns"> {
  /** The answer below holds from this price on, away from the assumed one. */
  price: number;
  side: "below" | "above";
}

export interface TurningPrice {
  id: string;
  /** The price the plan was made with. */
  value: number;
  /** Prices tried; between them and outside `turns` the answer stays. */
  from: number;
  to: number;
  turns: readonly Turn[];
}

/** The best route when materials cost this much, and the input it was solved for. */
export type AnswerAt = (prices: MaterialPrices) => { input: PlanInput; best: Route } | null;

const BELOW = [0.75, 0.5, 0.25, 0.1, 0] as const;
const ABOVE = [1.25, 1.5, 2, 3, 5, 10] as const;
/** How closely a turning price is pinned down, as a share of the assumed price. */
const CLOSE = 0.02;

export const withPrice = (prices: MaterialPrices, id: string, value: number): MaterialPrices => ({ quote: (x) => (x === id ? assumedPrice(value, "tried") : prices.quote(x)) });

export const repricedWorlds = (worlds: Worlds, prices: MaterialPrices): Worlds => new Map([...worlds].map(([ilvl, w]) => [ilvl, { ...w, graph: repriced(w.graph, prices) }]));

export function turningPrice(prices: MaterialPrices, id: string, answerAt: AnswerAt): TurningPrice | null {
  const value = amountOf(prices.quote(id));
  const now = answerAt(prices);
  if (!value || !now) return null;
  const changeAt = (price: number): CloseCall | null => {
    const other = answerAt(withPrice(prices, id, price));
    return other && changeOf({ id, label: id, plain: id, cause: "price" }, now.input, now.best, other.best, other.input);
  };
  /** The first tried price with another answer, then halfway between it and the last one without. */
  const search = (steps: readonly number[], side: Turn["side"]): Turn[] => {
    let same = value;
    for (const step of steps) {
      let [turned, change] = [value * step, changeAt(value * step)];
      if (!change) {
        same = turned;
        continue;
      }
      while (Math.abs(turned - same) > CLOSE * value) {
        const mid = (turned + same) / 2;
        const there = changeAt(mid);
        if (there) [turned, change] = [mid, there];
        else same = mid;
      }
      return [{ price: turned, side, changes: change.changes, start: change.start, first: change.first, turns: change.turns }];
    }
    return [];
  };
  return { id, value, from: 0, to: value * ABOVE[ABOVE.length - 1]!, turns: [...search(BELOW, "below"), ...search(ABOVE, "above")] };
}
