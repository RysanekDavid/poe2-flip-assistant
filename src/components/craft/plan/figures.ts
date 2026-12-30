import type { DocStep, PlanDocument } from "../../../core/craft/engine/planDocument";
import { singular } from "../../ui/item/itemNoun";
import type { DocStart } from "./answerModel";
import { duration } from "./goalModel";
import { money, percent } from "./money";

/**
 * The plan's walks count only the base that got sold or finished: the bases dropped on the way are
 * not in `reached` or `ends`. Every share shown has to say which of the two it is about.
 */

export const itemWord = (doc: PlanDocument): string => singular(doc.itemClass).toLowerCase();

/** "of sold bows" on a sale plan, "of finished bows" on a goal plan. */
export const lastBases = (doc: PlanDocument): string => `of ${doc.mode === "sell" ? "sold" : "finished"} ${itemWord(doc)}s`;

export interface BaseShares {
  /** Sold or kept as a good enough item. */
  usable: number;
  /** Sold below that. */
  unfinished: number;
  /** Given up for nothing. */
  dropped: number;
}

/** Per base bought, the engine's own count; older documents do not have it. */
export function baseShares(start: DocStart): BaseShares | null {
  const { basesEnd } = start;
  return basesEnd ? { usable: basesEnd.finished, unfinished: basesEnd.soldUnfinished, dropped: basesEnd.dropped } : null;
}

/** How often the aimed item comes out, per base where the plan allows it, else per sale. */
export function aimShareText(doc: PlanDocument, start: DocStart, ofLast: number): string {
  if (start.owned) return `It ends this well about ${percent(ofLast)} of the time it is sold.`;
  if (doc.mode === "sell" && start.basesPerSale !== undefined) return `About ${percent(ofLast / start.basesPerSale)} of bases end this well.`;
  return `About ${percent(ofLast)} ${lastBases(doc)} end this well.`;
}

export interface MissingNext {
  /** Share of this step's results the document has no step for. */
  share: number;
  /** What the plan would do next, most likely first. */
  labels: string[];
}

export function missingNext(step: DocStep): MissingNext | null {
  // the leads cover every item of the step, the outcomes only the one shown
  const gaps = (step.leads ?? step.outcomes).filter((o) => o.next.stepId === null && o.next.stop === null);
  if (gaps.length === 0) return null;
  const byLabel = new Map<string, number>();
  for (const o of gaps) byLabel.set(o.next.label, (byLabel.get(o.next.label) ?? 0) + o.chance);
  const sorted = [...byLabel].sort((a, b) => b[1] - a[1]);
  return { share: sorted.reduce((n, [, p]) => n + p, 0), labels: sorted.map(([l]) => l) };
}

type Solved = NonNullable<PlanDocument["plan"]>;
type Start = PlanDocument["starts"][number];

/** How far the bases on the market go; null where nobody read any listing. */
export function supplyText({ supply }: Start, exPerDiv: number | null): string | null {
  if (!supply) return null;
  const listed = supply.matched === null ? `the ${supply.read} cheapest listed bases` : `the ${supply.read} cheapest of ${supply.matched.toLocaleString("en-US")} listed bases`;
  if (supply.worthBuying === 0) return `Of ${listed}, none is cheap enough to be worth buying now.`;
  const sales = Math.round(supply.sales);
  return `Of ${listed}, ${supply.worthBuying} are worth buying: together about ${money(supply.total, exPerDiv)} profit from some ${sales} ${sales === 1 ? "sale" : "sales"} in ${duration(supply.hours * 3600)} of your time. What the others ask is not known.`;
}

/**
 * The engine's chance of meeting an item with no step, as a sentence: per finished item or sale where
 * it says, else per base. Null when it is not given or zero.
 */
export function strayText(doc: PlanDocument): string | null {
  const per = doc.plan?.strayPerItem;
  if (per !== undefined) {
    if (per <= 0) return null;
    const until = doc.mode === "sell" ? "Up to one sale" : `On the way to one finished ${itemWord(doc)}`;
    return `${until}, bases given up included, the chance to meet an item with no step is ${per < 0.01 ? "under 1%" : `about ${percent(per)}`}.`;
  }
  const share = doc.plan?.strayShare;
  if (share === undefined || share <= 0) return null;
  if (share < 0.01) return "Fewer than 1 base in 100 comes to an item this plan has no step for.";
  const n = 1 / share;
  // the share is simulated, so a figure like 97 would claim more than it knows
  return `About 1 base in ${n > 20 ? Math.round(n / 10) * 10 : Math.round(n)} comes to an item this plan has no step for.`;
}

/**
 * Results the card does not list but the plan has a step for, as an average count per finished item or
 * sale. It can pass one, so it is never worded as a chance. Null when the document does not count it.
 */
export function unlistedText(doc: PlanDocument): string | null {
  const often = doc.plan?.unlistedPerItem;
  if (often === undefined || often <= 0) return null;
  const until = doc.mode === "sell" ? "up to one sale" : `on the way to one finished ${itemWord(doc)}`;
  return `An item not listed here can still have a step: search by its mods. This happens ${often < 0.01 ? "less than 0.01" : `about ${often.toFixed(2)}`} times on average ${until}.`;
}

/** Masses this small change no figure a player is shown. */
const SPENT = 1e-4;
const MAX_USES = 500;

/**
 * Share of bases that reach a situation no step covers. The document gives no figure for it, so it
 * is followed through the leads; null when the document has none.
 */
export function steplessShare(plan: Solved): number | null {
  if (!plan.steps.some((s) => s.leads)) return null;
  // `otherLeads` also holds results too rare to list that do have a step; only older documents lack the exact figure
  const exact = plan.steps.some((s) => s.noStep !== undefined);
  const byId = new Map(plan.steps.map((s) => [s.id, s]));
  let at = new Map([[plan.steps[0]!.id, 1]]);
  let lost = 0;
  for (let use = 0; use < MAX_USES && at.size > 0; use++) {
    const next = new Map<string, number>();
    for (const [id, mass] of at) {
      const step = byId.get(id);
      if (!step?.leads) continue;
      lost += mass * ((exact ? step.noStep : step.otherLeads) ?? 0);
      for (const { chance, next: to } of step.leads) {
        if (to.stepId !== null) next.set(to.stepId, (next.get(to.stepId) ?? 0) + mass * chance);
        else if (to.stop === null) lost += mass * chance;
      }
    }
    at = new Map([...next].filter(([, mass]) => mass > SPENT));
  }
  return Math.min(1, lost);
}
