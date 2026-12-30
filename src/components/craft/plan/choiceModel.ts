import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { chosenStart } from "./answerModel";
import { plainName } from "./plainNames";

/** What the first screen says about each plan, so a player can pick the bow before reading a plan. */

/** What a plan is for. Survives a regenerated document: its id is shared by every goal plan and its date changes. */
export const planKey = (doc: PlanDocument): string => `${doc.mode}|${doc.league}|${doc.title}`;

/** Wanted mods no finished bow needs: the engine takes them only when they pay. */
export function welcomeOf(doc: PlanDocument): string | null {
  if (doc.mode !== "goal") return null;
  const needed = new Set(doc.goal.results.flatMap((r) => r.needs.flatMap((n) => n.anyOf)));
  const extra = doc.goal.wanted.filter((w) => !needed.has(w.label)).map((w) => plainName(w.label).replace(/, [a-z ]+ tier( or better)?$/, ""));
  return extra.length > 0 ? [...new Set(extra)].join(", ") : null;
}

export interface PlanName {
  head: string;
  detail: string | null;
}

/** "Physical bow to use: 135%+ …, flat Physical Damage welcome" reads as a bow and what is on it. */
export function planName(doc: PlanDocument): PlanName {
  const [first = doc.title, ...rest] = doc.title.split(": ");
  const after = rest.join(": ").replace(/, [^,]+ welcome$/, "");
  const made = doc.goal.results.find((r) => r.finished)?.label.replace(/^finished \w+: /, "") ?? null;
  const detail = after || made?.replace(/^% physical/, "increased physical damage") || null;
  return { head: first.replace(/ to use$/, ""), detail: detail && `${detail.charAt(0).toUpperCase()}${detail.slice(1)}` };
}

export interface CardFigures {
  /** Money on average until the bow is had, or sold once. */
  cost: number | null;
  /** Enough eight times in ten. */
  budget: number | null;
  seconds: number | null;
  bases: number | null;
  /** Sale plans: profit of one base, the given-up ones counted, and of one sale, costs taken off. */
  perBase: number | null;
  perSale: number | null;
}

const NONE: CardFigures = { cost: null, budget: null, seconds: null, bases: null, perBase: null, perSale: null };

export function figuresOf(doc: PlanDocument): CardFigures {
  const start = chosenStart(doc);
  if (!start) return NONE;
  const sells = doc.mode === "sell";
  return {
    // the goal's cost is the figure its page leads with; a sale's is the money one sale takes
    cost: sells ? (start.moneyNeeded?.mean ?? null) : start.net === null ? null : -start.net,
    budget: start.moneyNeeded?.eightInTen ?? null,
    seconds: start.secondsPerItem ?? null,
    bases: (sells ? start.basesPerSale : start.basesPerFinished) ?? null,
    perBase: sells ? start.net : null,
    perSale: sells ? (start.result?.mean ?? null) : null,
  };
}

export function basesText(bases: number): string {
  if (bases < 1.25) return "usually 1 base";
  return `about ${bases < 10 ? Math.round(bases * 10) / 10 : Math.round(bases)} bases`;
}

/** Sale plans first, then bows to use from the cheapest. */
export function grouped(plans: readonly ServedPlan[]): { sell: ServedPlan[]; use: ServedPlan[] } {
  const cost = (p: ServedPlan): number => figuresOf(p.document).cost ?? Number.POSITIVE_INFINITY;
  return {
    sell: plans.filter((p) => p.document.mode === "sell"),
    use: plans.filter((p) => p.document.mode === "goal").sort((a, b) => cost(a) - cost(b) || a.document.title.localeCompare(b.document.title)),
  };
}
