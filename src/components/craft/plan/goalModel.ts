import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { chosenStart } from "./answerModel";
import { about, money } from "./money";

/** A goal plan asks for one named item at the least cost, so cost and time take profit's place. */

/** Selling failed items may cover this much of the spending before the stated cost leans on it. */
export const RESALE_LIMIT = 0.1;

/** The share of the spending the stated cost expects back from failed items; null when it can't be told. */
export function resaleShare(doc: PlanDocument): number | null {
  const start = chosenStart(doc);
  if (!start || start.net === null || !start.moneyNeeded || start.moneyNeeded.mean <= 0) return null;
  return Math.max(0, 1 - -start.net / start.moneyNeeded.mean);
}

/**
 * Sellers' asks are not sales, so a cost that counts on them is not one to show. A document that
 * states what the misses could bring keeps that out of its cost, so only older ones need the check.
 */
export function reliesOnResale(doc: PlanDocument): boolean {
  if (doc.mode !== "goal" || doc.plan === null || chosenStart(doc)?.misses !== undefined) return false;
  return (resaleShare(doc) ?? 1) > RESALE_LIMIT;
}

/**
 * The start that takes the least money where the plan, which also counts time, chose another. A player
 * short of currency would rather have it, and nothing else on the page puts the two side by side.
 */
export function cheaperStartText(doc: PlanDocument, ex: number | null): string | null {
  const chosen = chosenStart(doc);
  if (doc.mode !== "goal" || !chosen || chosen.net === null || chosen.secondsPerItem === undefined || reliesOnResale(doc)) return null;
  const cheaper = doc.starts
    .flatMap((s) => (s.id !== chosen.id && !s.owned && s.net !== null && s.secondsPerItem !== undefined && -s.net < -chosen.net! ? [{ ...s, net: s.net, seconds: s.secondsPerItem }] : []))
    .sort((a, b) => b.net - a.net)[0];
  if (!cheaper) return null;
  // an average alone would promise more than it saves: the money that is usually enough can be as much
  const enough = cheaper.moneyNeeded ? ` (${money(cheaper.moneyNeeded.eightInTen, ex)} is enough 8 times in 10)` : "";
  return `Short of currency? Starting from a ${cheaper.label} takes ${about(-cheaper.net, ex)}${enough} and ${duration(cheaper.seconds)}, against ${about(-chosen.net, ex)} and ${duration(chosen.secondsPerItem)} for this plan. The steps here are not for that start.`;
}

/** "33 minutes", or hours once minutes stop meaning anything. */
export function duration(seconds: number): string {
  if (seconds < 90 * 60) {
    const minutes = Math.max(1, Math.round(seconds / 60));
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  }
  return `${(seconds / 3600).toFixed(1)} hours`;
}
