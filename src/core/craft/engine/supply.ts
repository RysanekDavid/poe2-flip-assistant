import type { Route } from "./plan";
import { PER_HOUR } from "./handling";

/** How far the bases on the market go. A profit per hour means nothing once they are bought up. */

/** The cheapest listings a base's price was read from, in Divine Orbs. */
export interface ListedSupply {
  asks: readonly number[];
  /** Listings the search found in total; null when it did not say. */
  matched: number | null;
}

export interface SupplyFacts {
  /** Listings whose ask was read, the cheapest first; what the others ask is not known. */
  read: number;
  matched: number | null;
  /** Of those read, how many ask less than the plan makes of them. */
  worthBuying: number;
  /** Profit of buying all of those and following the plan with each. */
  total: number;
  /** Sales that takes, and hours of handling. */
  sales: number;
  hours: number;
}

/** Null where nobody read listings, and for plans that sell nothing. */
export function supplyFacts({ start, earnings, price, net }: Route): SupplyFacts | null {
  if (!start.supply || !earnings || start.owned || price == null || net == null) return null;
  const most = price + net;
  const bought = start.supply.asks.filter((ask) => ask < most);
  return {
    read: start.supply.asks.length, matched: start.supply.matched, worthBuying: bought.length, total: bought.reduce((n, ask) => n + most - ask, 0),
    sales: bought.length * earnings.sold, hours: (bought.length * earnings.seconds) / PER_HOUR,
  };
}

/** Whether the listings known to be worth buying keep a player busy for an hour; null when nobody read any. */
export function lastsAnHour(r: Route): boolean | null {
  const facts = supplyFacts(r);
  return facts && facts.hours >= 1;
}
