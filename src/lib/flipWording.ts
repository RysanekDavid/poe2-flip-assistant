/**
 * What the flip numbers mean, in words. One place, so Home, the flip cards, the round trips and the
 * table can never claim different things about the same number. Pure; pinned by flipWordingCases.ts.
 */
import type { CxSummary } from "./discoverContract";

/** What "paid in N of 6 hours" counts: hours at or above `minEdgePct`, in a window that ends at `newestHour`. */
export interface HeldWindow {
  minEdgePct: number;
  windowHours: number;
  /** End of the newest stored exchange hour, unix seconds. */
  newestHour: number;
}

/** Past this age the newest stored hour is no longer "the last hour" a player would think of. */
const LAST_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export function heldWindow(cx: Pick<CxSummary, "newestHour" | "rankGate"> | null | undefined): HeldWindow | null {
  if (cx == null) return null;
  return { minEdgePct: cx.rankGate.minEdgePct, windowHours: cx.rankGate.windowHours, newestHour: cx.newestHour };
}

export const clock = (unixHour: number): string => new Date(unixHour * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** "last 6 hours", or "6 hours to 14:00" once the stored hours are too old to be called the last ones. */
export function windowText(w: HeldWindow, nowMs: number): string {
  const old = nowMs - w.newestHour * 1000 > LAST_MAX_AGE_MS;
  return old ? `${w.windowHours} hours to ${clock(w.newestHour)}` : `last ${w.windowHours} hours`;
}

/** The smallest edge an hour needs to count, as configured on the server: "5% or more". */
export const paidText = (w: Pick<HeldWindow, "minEdgePct">): string => `${Number(w.minEdgePct.toFixed(1))}% or more`;

/** "paid 5% or more in 4 of the last 6 hours"; null when either number is unknown, never "0 of 6". */
export function heldText(held: number | null, w: HeldWindow | null, nowMs: number): string | null {
  return held === null || w === null ? null : `paid ${paidText(w)} in ${held} of the ${windowText(w, nowMs)}`;
}

/** The exchange charges gold per item received; only the currencies' own fees are known to the app. */
export const FEE_NOT_COUNTED = "item's own gold fee not counted";

/** What a net edge leaves out: `feeComplete` is false when the traded item's own fee is unknown. */
export const feeText = (feeComplete: boolean): string => (feeComplete ? "after gold fees" : FEE_NOT_COUNTED);

/** Behind the round trips' "i": what a trip is, what the % leaves out and what the hour count means. */
export function roundTripTip(w: HeldWindow, nowMs: number, feesComplete: boolean): string {
  const fees = feesComplete ? "gold fees" : "the currencies' gold fees";
  const missing = feesComplete ? "" : " The item's own gold fee is not counted: we do not know it, so the real profit is lower.";
  return (
    "Buy the item with the first currency, sell it for the second, then change that back to the first. " +
    `The % is what is left after ${fees} and the change back.${missing} ` +
    `5/${w.windowHours}h means it paid ${paidText(w)} in 5 of the ${windowText(w, nowMs)}.`
  );
}

/**
 * A row without a usable exchange edge shows suggested orders at a preset distance from the current
 * price (core/priceEngine recommendOffsets). Its % follows from that distance alone, so it is a
 * target, not something seen or estimated on the market.
 */
export const TARGET_LABEL = "target";
export const TARGET_MEANING = "what you would earn if both orders fill at the suggested prices, before gold fees";

/** The one line under an edge that says what the number leaves out; null when it leaves out nothing. */
export function edgeNote(row: { source: "cx" | "estimated"; feeComplete: boolean }): string | null {
  if (row.source === "estimated") return `${TARGET_LABEL} = ${TARGET_MEANING}`;
  return row.feeComplete ? null : `Edge: ${FEE_NOT_COUNTED}`;
}

/** The notes a list of rows needs, each once. */
export const edgeNotes = (rows: ReadonlyArray<Parameters<typeof edgeNote>[0]>): string[] => [
  ...new Set(rows.map(edgeNote).filter((n): n is string => n !== null)),
];
