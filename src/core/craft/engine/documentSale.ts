import type { ItemWriter } from "./documentItems";
import { lastTouch } from "./finishing";
import type { Route } from "./plan";
import type { DocStep } from "./planDocument";
import { amountOf, type MaterialPrices, type SalePrep, type SocketFill, type Valuer } from "./prices";
import type { MaterialUse } from "./types";

/** What a player does to an item when the craft is over: runes into the free sockets, and before a sale Divine Orbs on low numbers. */

export interface SaleInput {
  route: Route;
  writer: ItemWriter;
  valueOf: Valuer;
  prices: MaterialPrices;
  /** Goes into every free socket of an item the player keeps; left out where nothing does. */
  runes?: SocketFill;
}

/** Four digits: more would pretend to a precision the prices don't have. */
export const rounded = (n: number): number => (n === 0 ? 0 : Number(n.toPrecision(4)));

export const usedOf = (list: readonly MaterialUse[], prices: MaterialPrices): NonNullable<DocStep["action"]>["materials"] =>
  list.map((m) => ({ id: m.id, label: m.label, qty: m.qty, price: amountOf(prices.quote(m.id)) }));

/** What the plan does to an item before it sells or keeps it; null for everything else. */
export const prepOf = ({ route, valueOf, runes }: SaleInput, s: number): SalePrep | null => lastTouch(route.world.graph, route.solution, valueOf, runes, s);

/** Rules for combinations as rare as this don't keep items that are otherwise sold alike apart. */
const RARE_RULE = 0.02;
export const saleKey = (prep: SalePrep | null): string =>
  prep == null ? "" : [prep.sockets ? "runes" : "", ...prep.rolls.filter((r) => r.chance >= RARE_RULE).map((r) => `${r.when.join("+")}<${Math.round(r.below)}`).sort()].join("|");

/** The two ways a finished item leaves the plan. */
export type LastStop = "sell" | "use";
const LAST = { sell: "sell it", use: "keep it" } as const;
export const saleLabel = ({ sockets, rolls }: SalePrep, stop: LastStop): string => [...(sockets ? ["fill the free sockets"] : []), ...(rolls.length > 0 ? ["roll its numbers again while they are too low"] : []), `then ${LAST[stop]}`].join(", ");

/** What a rule can end on (report.ts, socketsText), no longer true once they are filled. */
const FREE_SOCKETS = /; (one|\d+) free sockets?$/;

/** Combinations rarer than this are left to the plain "sell it". */
const LEAST_RULE = 0.005;

/** The rule for Divine Orbs before a sale, in words a player can follow with the bow in hand. */
export function rollAgain(i: SaleInput, state: number): Pick<DocStep, "rollAgain"> {
  const prep = prepOf(i, state);
  const rules = prep?.rolls.filter((r) => r.chance >= LEAST_RULE).map((r) => ({ when: [...r.when], below: Math.round(r.below), chance: rounded(r.chance), used: rounded(r.used) })) ?? [];
  const orb = prep?.materials.find((m) => m.id === "divine");
  if (!orb || rules.length === 0) return {};
  const lines = rules.map((r) => `under ${r.below} physical DPS${r.when.length > 0 ? ` with ${r.when.join(" and ")}` : ""}`);
  return {
    rollAgain: {
      text: `Use a Divine Orb as long as it is ${lines.join("; or ")}. Sell it as soon as it isn't.`,
      material: { id: orb.id, label: orb.label, qty: 1, price: amountOf(i.prices.quote(orb.id)) },
      used: rounded(orb.qty), rules,
    },
  };
}

/**
 * An item that ends with free sockets takes two steps: the runes go in, then it is sold or kept as step
 * `saleId`. `sold` is the step without them; what it says about the item in hand holds for both.
 */
export function withSockets(i: SaleInput, shown: number, saleId: string | null, sold: DocStep): DocStep[] {
  const { route: { world: { graph } }, writer, prices, valueOf } = i;
  const sockets = prepOf(i, shown)?.sockets;
  if (!sockets || !saleId) return [sold];
  const stop: LastStop = sold.stop === "use" ? "use" : "sell";
  const s = graph.states[shown]!;
  const filled = writer.item({ ...s, sockets: 0 });
  const next = { stepId: saleId, label: LAST[stop], stop };
  const bare = valueOf({ ...s, sockets: 0 }).value;
  const { rollAgain: rule, ...rest } = sold;
  const after = (n: number): number => rounded(n + sockets.cost);
  // what an item sells for has the runes taken off only where they are worth putting in for the sale
  const sale = sold.sellNow != null && (stop === "sell" || valueOf(s).prep?.().sockets) ? after(sold.sellNow) : sold.sellNow;
  const when = sold.group ? `${sold.group.rule.replace(FREE_SOCKETS, "")}; no free socket` : filled.label;
  return [
    {
      ...rest, stop: null,
      action: { id: `socket.before-${stop === "sell" ? "sale" : "use"}`, kind: "socket", label: `${sockets.materials[0]!.label} in every free socket`, materials: usedOf(sockets.materials, prices), cost: rounded(sockets.cost) },
      ...(sold.brief ? { outcomes: [], otherOutcomes: 1 } : { outcomes: [{ chance: 1, item: filled, next }] }), leads: [{ chance: 1, when, next }], otherLeads: 0,
      alternatives: [...(stop !== "sell" || bare == null || sold.sellNow == null ? [] : [{ id: "sell", label: "sell it without the runes", worse: rounded(Math.max(0, sold.sellNow - bare)) }]), ...sold.alternatives].slice(0, sold.brief ? 0 : 3),
    },
    {
      ...rest, id: saleId, item: filled, ...(sold.group ? { group: { ...sold.group, rule: when } } : {}),
      worth: after(sold.worth), sellNow: sale, alternatives: [], ...(rule ? { rollAgain: rule } : {}),
    },
  ];
}
