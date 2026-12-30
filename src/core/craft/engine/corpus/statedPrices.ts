import { amountOf, assumedPrice, type EngineQuote, type MaterialPrices } from "../prices";
import type { CaseDecision, CraftCase } from "./schema";

/**
 * Prices a case states for its own time. A stated cost pays for one use of everything it covers: the
 * materials of its decision, or the list the case records where the price is for a whole kit.
 * Everything but the dearest of them is taken at today's price, and the rest is what the dearest one
 * cost then. A total over many uses says nothing about one use and is not read.
 */

const ORB: Readonly<Record<string, string>> = { "orb-of-annulment": "annul", "exalted-orb": "exalted", "chaos-orb": "chaos", "regal-orb": "regal", "orb-of-transmutation": "transmute", "orb-of-augmentation": "aug", "divine-orb": "divine" };

export function materialId(name: string): string {
  const slug = name.toLowerCase().replace(/\(.*\)/, "").replaceAll("'", "").trim().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
  return ORB[slug] ?? slug;
}

/** Ids of everything one decision uses, as far as it is one use of each. */
export const usedIn = (d: CaseDecision): string[] => [...d.action.materials, ...d.action.omens].map(materialId);
const coveredBy = (d: CaseDecision): string[] => d.statedCostCovers?.materials.map(materialId) ?? usedIn(d);

const isTotal = (d: CaseDecision): boolean => d.onMiss === "repeat" && d.attemptsShown == null;

export function statedPrices(c: CraftCase, today: MaterialPrices): ReadonlyMap<string, EngineQuote> {
  const out = new Map<string, EngineQuote>();
  for (const d of c.decisions) {
    if (d.statedCostDiv == null || isTotal(d)) continue;
    const covered = coveredBy(d);
    const parts = covered.flatMap((id) => {
      const amount = id === "divine" ? null : amountOf(today.quote(id));
      return amount == null ? [] : [{ id, amount }];
    }).sort((a, b) => b.amount - a.amount);
    // one part without a price, and what is left over belongs to nobody
    if (d.statedCostCovers && parts.length < covered.length) continue;
    const [dearest, ...rest] = parts;
    if (!dearest || out.has(dearest.id)) continue;
    const then = d.statedCostDiv - rest.reduce((n, x) => n + x.amount, 0);
    const kit = d.statedCostCovers ? `: ${d.statedCostDiv} div covers ${covered.join(", ")}, the others at today's prices` : "";
    if (then > 0) out.set(dearest.id, assumedPrice(then, `stated in the case, decision ${d.n}${kit}`));
  }
  return out;
}

export const withStated = (today: MaterialPrices, stated: ReadonlyMap<string, EngineQuote>): MaterialPrices => ({ quote: (id) => stated.get(id) ?? today.quote(id) });

/** What the case paid for its base, in Divine Orbs; "73 exalt" is changed at today's rate. */
export function statedBase(c: CraftCase, today: MaterialPrices): number | null {
  if (c.start?.priceDiv != null) return c.start.priceDiv;
  const exalts = /(\d+(?:\.\d+)?)\s*exalt/i.exec(c.start?.priceAsSaid ?? "")?.[1];
  const rate = exalts == null ? null : amountOf(today.quote("exalted"));
  return exalts == null || rate == null ? null : Number(exalts) * rate;
}
