import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { ageText } from "./ageModel";
import { reasonToBuy } from "./answerModel";
import { duration } from "./goalModel";
import { askedText } from "./docItemView";
import { money } from "./money";
import { plainName } from "./plainNames";
import { oneIn } from "./riskModel";

/**
 * A finished bow against what is for sale, in words. Every price here is of an item the document
 * names, and where it is not the same item the difference is said with it.
 */

export type Buying = NonNullable<PlanDocument["buying"]>;
type Ask = NonNullable<Buying["floor"]>;

export interface Advice {
  kind: "buy" | "craft" | "not-measured";
  text: string;
}

const spread = (ask: Pick<Ask, "value" | "low" | "high">, ex: number | null): string => `${money(ask.value, ex)} (${money(ask.low, ex)} to ${money(ask.high, ex)})`;

type Effort = Pick<Buying, "craftCost" | "craftSeconds" | "craftWithTime">;

/** "13.4 div with your time at 5 div an hour": null where the document did not count time. */
function withTime(doc: PlanDocument, effort: Effort, ex: number | null): string | null {
  const rate = doc.plan?.timePricePerHour;
  return effort.craftWithTime === undefined || rate === undefined ? null : `${money(effort.craftWithTime, ex)} with your time at ${money(rate, ex)} an hour`;
}

/** "10.8 div and 31 minutes": money is only half of what crafting asks of a player. */
const takes = (effort: Effort, ex: number | null): string => `${money(effort.craftCost, ex)}${effort.craftSeconds === undefined ? "" : ` and ${duration(effort.craftSeconds)}`}`;

/** The price buying has to be above, the time buying takes already counted; older documents looked at money alone. */
const worthPaying = (effort: Effort & Pick<Buying, "worthPaying">): number => effort.worthPaying ?? effort.craftCost;

/** The one sentence on buying or crafting; null for a plan made to sell. */
export function adviceOf(doc: PlanDocument, ex: number | null): Advice | null {
  if (doc.mode !== "goal") return null;
  const buying = doc.buying;
  if (!buying) return { kind: "not-measured", text: "Whether buying it finished is cheaper was not measured." };
  const together = withTime(doc, buying, ex);
  const cost = together ? `${takes(buying, ex)}, ${together},` : takes(buying, ex);
  if (buying.decision === "buy") {
    const reason = reasonToBuy(buying);
    const price = reason ? `${reason.same ? "one like it" : "a stronger one"} is asked at ${money(reason.ask.value, ex)}, and crafting yours takes ${cost} on average` : `crafting takes ${cost} on average`;
    return { kind: "buy", text: `Buy instead of crafting: ${price}.` };
  }
  if (buying.decision === "craft") return { kind: "craft", text: `Crafting is cheaper than buying: it takes ${cost} on average.` };
  // two bows have a limit each, said with the bow it belongs to
  if (buying.plain) return { kind: "not-measured", text: "Nobody measured what either bow below costs to buy." };
  const limit = money(buying.worthPaying ?? doc.verdict.breakEven?.value ?? buying.craftCost, ex);
  return { kind: "not-measured", text: `Nobody measured what one like it costs to buy. Craft only if buying one costs more than ${limit}.` };
}

/** One of the bows a goal plan speaks of: what it costs to craft and what it hits for. */
export interface Bow {
  name: string;
  cost: string;
  /** Money and time as one figure; null where the document did not count time. */
  together: string | null;
  dps: string | null;
  /** The price buying has to be above for crafting to pay; null where buying was settled or the advice says it. */
  limit: string | null;
}

/** `typical` is an average, so the range around it is said as its own figure. */
function dpsText(dps: Buying["finishedDps"]): string {
  const [typical, low, high] = [dps.typical, dps.low, dps.high].map((n) => Math.round(n).toLocaleString("en-US"));
  return `About ${typical} physical DPS on average with runes in, ${low} to ${high} eight times in ten.`;
}

/**
 * The bow these steps make and, where they pay for more than the goal asks, the one that just meets
 * it, so that the dearer craft is never read as the only one.
 */
export function bowsOf(doc: PlanDocument, ex: number | null): Bow[] {
  const buying = doc.mode === "goal" ? doc.buying : undefined;
  if (!buying) return [];
  // an older document does not say what the figure leaves out, and it says nothing about an elemental bow
  const counts = buying.notInDps !== undefined || doc.goal.wanted.some((w) => w.label.includes("Physical Damage"));
  const bow = (name: string, effort: Effort, dps: Buying["finishedDps"], limit: string | null): Bow => ({
    name,
    cost: `${takes(effort, ex)} to craft`,
    together: withTime(doc, effort, ex),
    dps: counts ? dpsText(dps) : null,
    limit,
  });
  const { plain } = buying;
  if (!plain) return [bow("The bow these steps make", buying, buying.finishedDps, null)];
  // without this the limit looks like a slip beside the figure with time, which it sits just under
  const counted = buying.buySeconds === undefined ? "" : ` The ${duration(buying.buySeconds)} buying takes is counted.`;
  const limit = (what: string, effort: Effort & Pick<Buying, "worthPaying">): string | null =>
    buying.decision === "not-measured" ? `${what} only if one like it costs more than ${money(worthPaying(effort), ex)} to buy.${counted}` : null;
  return [
    bow("Just meets the goal (to compare; no steps for it here)", plain, plain.finishedDps, limit("If this is all you need, craft", plain)),
    bow("The bow these steps make", buying, buying.finishedDps, limit("Follow these steps", buying)),
  ];
}

/** What a player would miss by reading the DPS figure as all the bow does. */
export function notCounted(doc: PlanDocument): string | null {
  const left = doc.buying?.notInDps ?? [];
  if (left.length === 0) return null;
  if (left.every((label) => /Fire|Cold|Lightning/.test(label))) return "The elemental damage is not in the DPS figure.";
  return `Not in the DPS figure: ${left.map(plainName).join("; ")}.`;
}

const unasked = (doc: PlanDocument): string[] => (doc.buying?.stronger?.notAsked ?? []).map((label) => askedText(doc, label));

/** The price of the stronger bow is of bows the search let through, wanted mods or not. */
export function unaskedText(doc: PlanDocument, ex: number | null): string | null {
  const stronger = doc.buying?.stronger ?? null;
  const mods = unasked(doc);
  // where one like it is the reason to buy, the stronger price is not the one to check
  const settledByAnother = doc.buying?.decision === "buy" && reasonToBuy(doc.buying)?.same === true;
  if (!stronger || mods.length === 0 || settledByAnother) return null;
  const them = mods.length === 1 ? "it is" : "they are all";
  return `The search behind the ${money(stronger.value, ex)} price did not ask for: ${mods.join("; ")}. Check ${them} on a bow before you pay.`;
}

/** How long ago the oldest search behind an ask was made. */
function pricedText(ask: Ask, nowMs: number): string {
  const times = ask.from.flatMap((s) => (s.capturedAt ? [Date.parse(s.capturedAt)] : []));
  return times.length === 0 ? "" : `, priced ${ageText(Math.max(0, nowMs - Math.min(...times)))} ago`;
}

const between = (ask: Ask): string => (ask.from.length > 1 ? `, worked out between searches at ${ask.from.map((s) => Math.round(s.minDps)).join(" and ")} DPS` : "");

/** What is for sale near this item, each line saying how it differs from what the plan makes. */
export function referenceLines(doc: PlanDocument, ex: number | null, nowMs: number): string[] {
  const buying = doc.buying;
  if (!buying) return [];
  const { same, floor, stronger } = buying;
  const lines: string[] = [];
  if (same) lines.push(`The same damage and every wanted mod: asked at ${spread(same, ex)}${between(same)}${pricedText(same, nowMs)}.`);
  if (floor) {
    const without = buying.missing.map(plainName).join(" and ");
    lines.push(`The same damage but without ${without}: asked at ${spread(floor, ex)}${between(floor)}${pricedText(floor, nowMs)}. One like yours should cost at least that.`);
  }
  if (stronger) {
    const [search] = stronger.from;
    const sellers = search?.sellers == null ? "" : `, ${search.sellers} sellers read`;
    const weaker = stronger.beats > 0.05 ? ` About ${oneIn(stronger.beats)} of the bows you would finish hit no harder than it.` : "";
    const mods = unasked(doc);
    const open = mods.length > 0 ? ` Its search did not ask for: ${mods.join("; ")}.` : "";
    lines.push(`A stronger one (${search?.label}): asked at ${spread(stronger, ex)}${sellers}${pricedText(stronger, nowMs)}.${weaker}${open}`);
  }
  if (lines.length === 0) lines.push("No price of a bow like this, or near it, was measured.");
  return lines;
}
