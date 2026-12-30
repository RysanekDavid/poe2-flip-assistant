import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { singular } from "../../ui/item/itemNoun";
import type { DocStart } from "./answerModel";
import { basesText } from "./choiceModel";
import { duration } from "./goalModel";
import { money } from "./money";

/** The average hides how often a player walks away poorer, so that is said next to it. */

export interface Risk {
  text: string;
  tone: "bad" | "mixed" | "calm" | "unknown";
}

const FRACTIONS = [
  [1, 10], [1, 5], [1, 4], [1, 3], [2, 5], [1, 2], [3, 5], [2, 3], [3, 4], [4, 5], [9, 10],
] as const;

/** A share as players say it: "3 in 4". */
export function oneIn(share: number): string {
  const [n, d] = FRACTIONS.reduce((best, f) => (Math.abs(f[0] / f[1] - share) < Math.abs(best[0] / best[1] - share) ? f : best));
  return `${n} in ${d}`;
}

export function riskOf(doc: PlanDocument, start: DocStart): Risk | null {
  // an item the player holds has one go, and the plan states no odds for it
  if (doc.mode !== "sell" || start.owned) return null;
  const p = start.noProfitChance;
  if (p === undefined) return { text: "How often the first sale loses money is not known.", tone: "unknown" };
  const pays = start.net !== null && start.net > 0;
  if (p >= 0.995) return { text: "Every first sale loses money.", tone: "bad" };
  if (p > 0.6) {
    const gain = pays ? ` The profit comes from the occasional good ${singular(doc.itemClass).toLowerCase()}.` : "";
    return { text: `Most first sales lose money: about ${oneIn(p)}.${gain}`, tone: "bad" };
  }
  if (p >= 0.4) return { text: `About half of first sales lose money.${pays ? " The better ones make up for it." : ""}`, tone: "mixed" };
  if (p > 0.15) return { text: `About ${oneIn(p)} first sales lose money.`, tone: "mixed" };
  if (p > 0.05) return { text: `Few first sales lose money: about ${oneIn(p)}.`, tone: "calm" };
  return { text: "First sales rarely lose money.", tone: "calm" };
}

export const RISK_TONE: Record<Risk["tone"], string> = {
  bad: "text-amber-300",
  mixed: "text-amber-200",
  calm: "text-neutral-300",
  unknown: "text-neutral-400",
};

/** How far a sum goes; null when the document does not say how many bases a sale takes. */
export function basesFor(doc: PlanDocument, start: DocStart, budgetDiv: number, exPerDiv: number | null): string | null {
  const { basesPerSale, moneyNeeded } = start;
  if (doc.mode !== "sell" || basesPerSale === undefined || !moneyNeeded || moneyNeeded.mean <= 0) return null;
  const bases = Math.floor((budgetDiv * basesPerSale) / moneyNeeded.mean);
  if (bases < 1) return null;
  return `${money(budgetDiv, exPerDiv)} is about ${bases} ${bases === 1 ? "base" : "bases"} with the currency they take, on average. Reaching the first sale takes ${basesPerSale.toFixed(1)}.`;
}

/** How much less often a start must lose before it is worth pointing out. */
const SAFER_BY = 0.2;

/** The paying start that loses money least often, when that is clearly less often than the plan's. */
export function saferStart(doc: PlanDocument, chosen: DocStart): DocStart | null {
  const mine = chosen.noProfitChance;
  if (doc.mode !== "sell" || mine === undefined) return null;
  const safer = doc.starts.filter((s) => !s.owned && s.net !== null && s.net > 0 && s.noProfitChance !== undefined && s.noProfitChance <= mine - SAFER_BY);
  // among the safer ones the one that pays best, not the one that merely loses least
  return safer.reduce<DocStart | null>((a, b) => (a === null || b.net! > a.net! ? b : a), null);
}

const listed = (parts: readonly string[]): string => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)!}`);

/** What a sale of this start asks of a player, as far as the document says. */
function needs(start: DocStart, exPerDiv: number | null): string {
  const { basesPerSale, secondsPerItem, moneyNeeded } = start;
  return listed([
    ...(basesPerSale === undefined ? [] : [basesText(basesPerSale)]),
    ...(secondsPerItem === undefined ? [] : [duration(secondsPerItem)]),
    ...(moneyNeeded ? [`${money(moneyNeeded.eightInTen, exPerDiv)} to bring`] : []),
  ]);
}

/** The price of losing less often: a safer start can take many times the bases and the time. */
export function saferNeeds(safer: DocStart, chosen: DocStart, exPerDiv: number | null): string | null {
  const [theirs, mine] = [needs(safer, exPerDiv), needs(chosen, exPerDiv)];
  return theirs && mine ? `Per sale it takes ${theirs} (enough 8 times in 10), against ${mine} for this plan.` : null;
}
