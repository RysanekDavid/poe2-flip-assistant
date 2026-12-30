import { lowerConfidence, unknownPrice, type AssumedPrice, type KnownPrice, type PriceQuote, type UnknownPrice } from "./contract";

/**
 * Prices between measured quality steps. Each step was searched as "at least this much" (400+
 * physical DPS), so a step's price is a floor for every better item, and a better step that costs
 * less caps the worse one: nobody pays more for less.
 *
 * Between two priced steps the price is interpolated on a log scale, one confidence notch lower.
 * Past the best priced step it stays at that step's price: the better item is worth at least that,
 * and how much more is not known. Below the lowest step nothing is known.
 *
 * Steps can also be assumed prices. What is worked out from one stays an assumption.
 */
export interface PriceStep<Q extends StepQuote = StepQuote> {
  /** Quality this step was searched from, e.g. physical DPS. */
  at: number;
  quote: Q;
}

export type StepQuote = PriceQuote | AssumedPrice;
type Amount = KnownPrice | AssumedPrice;

interface PricedStep {
  at: number;
  quote: Amount;
}

function cap(q: Amount, max: Amount): Amount {
  if (q.value <= max.value) return q;
  const capped = { value: max.value, low: Math.min(q.low, max.low), high: Math.max(max.value, Math.min(q.high, max.high)), reason: `${q.reason}; capped at the price of a better step` };
  return q.status === "assumed" ? { ...q, ...capped } : { ...q, ...capped, confidence: lowerConfidence(q.confidence) };
}

/** Priced steps in ascending quality, each capped by every better one. */
function pricedSteps(steps: readonly PriceStep[]): PricedStep[] {
  const out: PricedStep[] = [];
  for (const s of [...steps].sort((a, b) => b.at - a.at)) {
    if (s.quote.status === "unknown") continue;
    const better = out[0];
    out.unshift({ at: s.at, quote: better == null ? s.quote : cap(s.quote, better.quote) });
  }
  return out;
}

const mix = (a: number, b: number, t: number): number => Math.exp(Math.log(a) * (1 - t) + Math.log(b) * t);
const minOf = (a: number | null, b: number | null): number | null => (a == null || b == null ? null : Math.min(a, b));

function between(a: PricedStep, b: PricedStep, at: number): Amount {
  const t = (at - a.at) / (b.at - a.at);
  const [x, y] = [a.quote, b.quote];
  const made = { value: mix(x.value, y.value, t), low: mix(x.low, y.low, t), high: mix(x.high, y.high, t), reason: `interpolated between the ${a.at}+ and ${b.at}+ steps` };
  if (x.status === "assumed" || y.status === "assumed") return { status: "assumed", ...made };
  const weaker = x.confidence === "low" || y.confidence === "low" ? "low" : x.confidence === "medium" ? "medium" : y.confidence;
  return {
    ...x,
    ...made,
    sellers: minOf(x.sellers, y.sellers),
    matched: minOf(x.matched, y.matched),
    depth: null,
    capturedAt: Math.min(x.capturedAt, y.capturedAt),
    confidence: lowerConfidence(weaker),
  };
}

function checkLeague(league: string, steps: readonly PriceStep[]): void {
  for (const { quote } of steps) if (quote.status !== "assumed" && quote.league !== league) throw new Error(`price steps mix leagues: "${quote.league}" in a "${league}" table`);
}

export function priceAtStep(league: string, steps: ReadonlyArray<PriceStep<PriceQuote>>, at: number): PriceQuote;
export function priceAtStep(league: string, steps: readonly PriceStep[], at: number): Amount | UnknownPrice;
export function priceAtStep(league: string, steps: readonly PriceStep[], at: number): Amount | UnknownPrice {
  checkLeague(league, steps);
  const priced = pricedSteps(steps);
  const best = priced[priced.length - 1];
  const worst = priced[0];
  if (best == null || worst == null) return unknownPrice(league, "no quality step has a price");
  if (at < worst.at) return unknownPrice(league, `below the lowest priced step (${worst.at}+)`);
  if (at > best.at) {
    const reason = `at least the ${best.at}+ price; nothing better is priced, so the extra is not counted`;
    return best.quote.status === "assumed" ? { ...best.quote, reason } : { ...best.quote, confidence: "low", reason };
  }
  const exact = priced.find((s) => s.at === at);
  if (exact != null) return exact.quote;
  const upper = priced.findIndex((s) => s.at > at);
  const a = priced[upper - 1];
  const b = priced[upper];
  if (a == null || b == null) throw new Error(`no steps around ${at}`);
  return between(a, b, at);
}
