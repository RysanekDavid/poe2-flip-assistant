/**
 * Money and chances as the plan page prints them. Divine stays the unit down to a tenth, so a base
 * reads "0.57 div"; smaller step costs turn into Exalted, where two decimals of Divine would all look alike.
 */

const EX_BELOW_DIV = 0.1;

/** A budget is rounded up and a limit down, so that the figure shown passes the test it states. */
type Rounding = "near" | "up" | "down";

function amount(value: number, maximumFractionDigits: number, rounding: Rounding): string {
  const scale = 10 ** maximumFractionDigits;
  // the slack keeps a figure that is already round from being pushed off by float noise
  const rounded = rounding === "up" ? Math.ceil(value * scale - 1e-6) / scale : rounding === "down" ? Math.floor(value * scale + 1e-6) / scale : value;
  return rounded.toLocaleString("en-US", { maximumFractionDigits });
}

/** Below this an amount in Divine is noise: without an Exalted rate it is only bounded. */
const DIV_FLOOR = 0.01;

function size(div: number, exPerDiv: number | null, rounding: Rounding = "near"): string {
  if (div >= 1) return `${amount(div, 1, rounding)} div`;
  if (div >= EX_BELOW_DIV) return `${amount(div, 2, rounding)} div`;
  if (exPerDiv !== null) {
    const ex = div * exPerDiv;
    return `${amount(ex, ex >= 10 ? 0 : 1, rounding)} ex`;
  }
  return div < DIV_FLOOR ? `under ${DIV_FLOOR} div` : `${amount(div, 3, rounding)} div`;
}

/** An unknown amount says so; only a real zero reads as nothing. */
export function money(div: number | null, exPerDiv: number | null): string {
  if (div === null) return "unknown";
  if (div === 0) return "nothing";
  return `${div < 0 ? "−" : ""}${size(Math.abs(div), exPerDiv)}`;
}

function bound(div: number | null, exPerDiv: number | null, rounding: Rounding): string {
  if (div === null || div <= 0) return money(div, exPerDiv);
  return size(div, exPerDiv, rounding);
}

/** Money to have: enough as written. */
export const budgetText = (div: number | null, exPerDiv: number | null): string => bound(div, exPerDiv, "up");

/** A price to stay under: never above the real limit. */
export const limitText = (div: number | null, exPerDiv: number | null): string => bound(div, exPerDiv, "down");

/** "about 3 div", without saying "about" of a bound or of nothing known. */
export function about(div: number | null, exPerDiv: number | null): string {
  const text = money(div, exPerDiv);
  return text.startsWith("under ") || text === "unknown" || text === "nothing" ? text : `about ${text}`;
}

/** For profits, where the sign is the point. */
export function signedMoney(div: number | null, exPerDiv: number | null): string {
  if (div === null) return "unknown";
  if (div === 0) return "0 div";
  const sign = div > 0 ? "+" : "−";
  const text = size(Math.abs(div), exPerDiv);
  return text.startsWith("under ") ? `under ${sign}${text.slice(6)}` : `${sign}${text}`;
}

/** A chance from 0 to 1. A rare result is never rounded to 0%. */
export function percent(chance: number): string {
  if (chance <= 0) return "0%";
  if (chance < 0.01) return "under 1%";
  if (chance > 0.99 && chance < 1) return "over 99%";
  return `${Math.round(chance * 100)}%`;
}

/** The asking price behind a sale figure, said after it; nothing where the plan does not carry it. */
export const askingText = (ask: number | null | undefined, exPerDiv: number | null): string => (ask == null ? "" : ` (sellers ask ${about(ask, exPerDiv)})`);
