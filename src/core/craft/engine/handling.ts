import type { ActionKind } from "./types";

/**
 * How long a player's hands are busy, in seconds. ASSUMPTIONS, not measurements, and the only place
 * they are written down: plans and ways to start are ranked by profit per this time. Waiting for a
 * buyer is not in it, and neither is collecting the currency. Pass other times to a plan to test them.
 */
export interface HandlingTimes {
  /** One use of a currency, its omens included. */
  click: number;
  /** One set of options at the Well of Souls. */
  reveal: number;
  /** Finding and collecting one base. */
  buy: number;
  /** Pricing, listing and handing over one item. */
  sell: number;
}

export const HANDLING: HandlingTimes = { click: 3, reveal: 10, buy: 60, sell: 120 };

export const secondsOf = (kind: ActionKind, t: HandlingTimes): number => (kind === "reveal" ? t.reveal : t.click);

/** Rates are kept per second and shown per hour. */
export const PER_HOUR = 3600;

/** A winner that changes when buying and selling take half or twice as long is a close call. */
export const TIME_READINGS: ReadonlyArray<{ id: string; label: string; plain: string; scale: number }> = [
  { id: "trading-half", label: "buying and selling take half as long", plain: "buying and selling take you half as long as assumed", scale: 0.5 },
  { id: "trading-double", label: "buying and selling take twice as long", plain: "buying and selling take you twice as long as assumed", scale: 2 },
];

export const scaleTrading = (t: HandlingTimes, scale: number): HandlingTimes => ({ ...t, buy: t.buy * scale, sell: t.sell * scale });
