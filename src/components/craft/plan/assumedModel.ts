import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { money } from "./money";

/**
 * A price nobody measured decides real moves, unless the engine solved the plan again at other
 * prices and found none that changes them. Then only the money depends on the guess, and saying
 * more would frighten a player off advice that holds.
 */

type Turning = NonNullable<PlanDocument["turningPrices"]>[number];

export interface AssumedPrice {
  id: string;
  label: string;
  value: number;
  /** What was tried; null when the document does not say. */
  tried: Turning | null;
}

/** The assumed prices the shown steps actually spend. */
export function assumedUsed(doc: PlanDocument): AssumedPrice[] {
  const used = new Set(doc.plan?.steps.flatMap((s) => s.action?.materials.map((m) => m.id) ?? []) ?? []);
  return doc.prices.materials.flatMap(({ id, label, value, status }) =>
    status === "assumed" && value !== null && used.has(id) ? [{ id, label, value, tried: doc.turningPrices?.find((t) => t.id === id) ?? null }] : [],
  );
}

/** Checked, and no price tried gives other advice. */
export const isSteady = (a: AssumedPrice): boolean => a.tried !== null && a.tried.turns.length === 0;

/** The guesses that could still change what to do. */
export const unsteady = (list: readonly AssumedPrice[]): AssumedPrice[] => list.filter((a) => !isSteady(a));

export const assumedText = (list: readonly AssumedPrice[], exPerDiv: number | null): string =>
  list.map((a) => `${a.label} (${money(a.value, exPerDiv)})`).join(", ");

export const triedRange = (tried: Turning, exPerDiv: number | null): string =>
  `${tried.from === 0 ? "nothing" : money(tried.from, exPerDiv)} to ${money(tried.to, exPerDiv)}`;

export function steadyText(a: AssumedPrice, exPerDiv: number | null): string {
  return `${a.label} has no market price; the plan uses ${money(a.value, exPerDiv)}. The advice is the same at any price from ${triedRange(a.tried!, exPerDiv)}; only the money changes.`;
}

function turnText(turn: Turning["turns"][number], exPerDiv: number | null): string {
  const news = [
    ...(turn.changes.includes("verdict") ? ["this craft is no longer the advice"] : []),
    ...(turn.changes.includes("start") ? [`buy a ${turn.start} instead`] : []),
    ...(turn.changes.includes("first-action") ? [`start with ${turn.first}`] : []),
  ];
  return `At ${money(turn.price, exPerDiv)} or ${turn.side === "above" ? "more" : "less"}: ${news.join(", ")}.`;
}

export function guessText(list: readonly AssumedPrice[], exPerDiv: number | null): string {
  const turns = list.flatMap((a) => a.tried?.turns.map((t) => `${a.label}: ${turnText(t, exPerDiv)}`) ?? []);
  const tail = turns.length > 0 ? turns.join(" ") : "The steps that use it, and the money here, depend on it.";
  return `Price is a guess: ${assumedText(list, exPerDiv)}. ${tail}`;
}

/** Matched by name, for the engine's sentences that carry no id. */
export const namesAssumed = (text: string, list: readonly AssumedPrice[]): boolean => list.some((a) => text.includes(a.label));
