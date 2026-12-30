/**
 * The judge's own numbers, in one place. None of them comes from the engine, and each is printed with
 * a score.
 */

/** Two choices tie when they are this close: a share of the smaller amount AND no more than the cap. */
export const TIE_SHARE = 0.05;
export const TIE_CAP_DIV = 0.5;
/** Below this a difference is rounding. */
export const NOISE_DIV = 0.005;
/** How far an exchange price may be off. The exchange gives one number, so the range is stated here. */
export const PRICE_UNCERTAINTY = 0.2;

/** Symmetric: which of the two is the expert's does not matter. */
export const isTie = (a: number, b: number): boolean => Math.abs(a - b) <= Math.min(TIE_CAP_DIV, TIE_SHARE * Math.min(Math.abs(a), Math.abs(b)));

/** The bar the engine has to clear (engine design, M1). */
export const BAR = { agreement: 0.75, decisions: 24, bill: 0.25, simulator: 0.02 } as const;
