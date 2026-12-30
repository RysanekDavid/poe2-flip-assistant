import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { chosenStart, type DocStart } from "./answerModel";
import { budgetText, limitText, money } from "./money";

/** Which start a budget allows, and why the others are worse than the plan's. */

export type Mode = PlanDocument["mode"];
/** tight: the base is affordable, seeing it through eight times in ten is not. */
export type Fit = "fits" | "tight" | "too-expensive" | "unknown";

/** What it takes to see a start through: the money that is enough in eight of ten cases. */
export const needOf = (s: DocStart): number | null =>
  // an owned item's figure ends where the item is given up, so it says nothing about what to bring
  s.owned ? null : (s.moneyNeeded?.eightInTen ?? s.price.value);

export function fitOf(start: DocStart, budgetDiv: number): Fit {
  const price = start.price.value;
  const need = needOf(start);
  if (price === null || need === null) return "unknown";
  // a budget typed in Exalted or Chaos comes back through a rate, a hair off the Divine it stands for
  if (need <= budgetDiv + 1e-9) return "fits";
  return price <= budgetDiv ? "tight" : "too-expensive";
}

/** Selling, the most profit per base; for a goal the engine weighs money and time, and only its order says how. */
const rank = (s: DocStart, mode: Mode, order: number): number => (mode === "sell" ? (s.net ?? -Infinity) : -order);
const pays = (s: DocStart, mode: Mode): boolean => s.net !== null && (mode === "goal" || s.net > 0);

/** An unknown result is not a loss: it stays where the player sees it. */
export const losesMoney = (s: DocStart, mode: Mode): boolean => mode === "sell" && s.net !== null && s.net <= 0;

/** Most profit per base first; the ones nobody can work out last. */
export const byNet = (starts: readonly DocStart[]): DocStart[] => [...starts].sort((a, b) => (b.net ?? -Infinity) - (a.net ?? -Infinity));

export type BudgetPick =
  | { kind: "best"; start: DocStart; hasSteps: boolean }
  | { kind: "none"; reason: string };

function noneReason(doc: PlanDocument, budgetDiv: number, exPerDiv: number | null): string {
  const paying = doc.starts.filter((s) => pays(s, doc.mode));
  const goal = doc.mode === "goal";
  if (paying.length === 0) return goal ? "No start has a known cost." : "No start with a known price makes money, whatever the budget.";
  const cheapest = paying.reduce((a, b) => ((needOf(b) ?? Infinity) < (needOf(a) ?? Infinity) ? b : a));
  const need = budgetText(needOf(cheapest), exPerDiv);
  // rounded down, or a budget just short of the need would read the same as the need
  const have = limitText(budgetDiv, exPerDiv);
  if (paying.some((s) => fitOf(s, budgetDiv) === "tight")) {
    return `None is safe with ${have}: you could buy a base, but might run out before ${goal ? "you have the item" : "a sale"}. The cheapest to see through needs ${need}.`;
  }
  return `None fits ${have}. The cheapest to see through needs ${need}.`;
}

export function pickForBudget(doc: PlanDocument, budgetDiv: number, exPerDiv: number | null): BudgetPick {
  const open = doc.starts.filter((s) => pays(s, doc.mode) && fitOf(s, budgetDiv) === "fits");
  if (open.length === 0) return { kind: "none", reason: noneReason(doc, budgetDiv, exPerDiv) };
  // the plan's own start comes first whenever the money covers it: it is the one with steps
  const planned = chosenStart(doc);
  const own = open.find((s) => s.id === planned?.id);
  if (own) return { kind: "best", start: own, hasSteps: true };
  const at = (s: DocStart): number => rank(s, doc.mode, doc.starts.indexOf(s));
  const best = open.reduce((a, b) => (at(b) > at(a) ? b : a));
  return { kind: "best", start: best, hasSteps: best.id === doc.plan?.startId };
}

function slowerOrDearer(start: DocStart, chosen: DocStart): string {
  const [mine, theirs] = [start.basesPerFinished, chosen.basesPerFinished];
  if (mine !== null && theirs !== null && mine > 2 * theirs) return `${Math.round(mine)} bases per finished item`;
  if ((needOf(start) ?? 0) > 1.5 * (needOf(chosen) ?? Infinity)) return "ties up more money";
  return "takes more time per profit";
}

/** A few words on why a start is not the one the plan takes. */
export function whyNot(start: DocStart, chosen: DocStart | null, mode: Mode, exPerDiv: number | null): string {
  if (start.price.status === "unknown") return "no price for this base";
  if (start.net === null) return "can't be worked out";
  if (mode === "sell" && start.net <= 0) {
    const loss = `loses ${money(Math.abs(start.net), exPerDiv)} per base`;
    return start.first.id === "sell" ? `too expensive: no craft earns it back, ${loss}` : loss;
  }
  if (!chosen || chosen.net === null) return "not the best start";
  if (start.net >= chosen.net) return mode === "sell" ? `more per base, but ${slowerOrDearer(start, chosen)}` : "cheaper, but takes longer";
  const gap = money(chosen.net - start.net, exPerDiv);
  if (mode === "goal") return `costs ${gap} more on average`;
  const bases = slowerOrDearer(start, chosen);
  return `${gap} less per base${bases.endsWith("finished item") ? `, ${bases}` : ""}`;
}

/** The start without its base name, for a list already grouped by base. */
export const shortLabel = (s: DocStart): string => s.label.replace(s.base, "").replace(/\s+,/g, ",").replace(/\s+/g, " ").trim();
