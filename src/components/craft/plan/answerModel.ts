import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { duration } from "./goalModel";
import { about, budgetText, money } from "./money";

/** The one sentence at the top of the plan page: what to do, said first. */

export type DocStart = PlanDocument["starts"][number];
export type AnswerTone = "craft" | "sell" | "buy" | "skip" | "unknown" | "close";

export interface Answer {
  tone: AnswerTone;
  /** The first sentence. A buy, skip or close call says so here. */
  headline: string;
  /** What else decides it, one sentence or nothing. */
  detail: string | null;
}

/** The start the steps belong to; without a solved plan, the one marked as chosen. */
export function chosenStart(doc: PlanDocument): DocStart | null {
  return doc.starts.find((s) => s.id === doc.plan?.startId) ?? doc.starts.find((s) => s.chosen) ?? null;
}

export const isCloseCall = (doc: PlanDocument): boolean => (doc.closeCalls?.length ?? 0) > 0;

export function priceText(start: DocStart, exPerDiv: number | null): string {
  const { status, value } = start.price;
  if (status === "unknown" || value === null) return "price unknown";
  return `${about(value, exPerDiv)}${status === "assumed" ? " (assumed price)" : ""}`;
}

function missingText(line: string): string {
  const priceOf = /^price of: (.+)$/.exec(line);
  return priceOf ? `the price of ${priceOf[1]}` : line;
}

function breakEvenText(breakEven: NonNullable<PlanDocument["verdict"]["breakEven"]>, exPerDiv: number | null): string {
  // a threshold to get above, so it is never written lower than it is
  const value = budgetText(breakEven.value, exPerDiv);
  if (breakEven.of === "the finished item") return `Worth crafting only if the finished item sells above ${value}.`;
  return `Break-even for ${breakEven.of}: ${value}.`;
}

function unknownAnswer(doc: PlanDocument, exPerDiv: number | null): Answer {
  const [first, ...rest] = doc.verdict.missing;
  const more = rest.length > 0 ? ` (and ${rest.length} more)` : "";
  return {
    tone: "unknown",
    headline: first ? `No answer yet: nobody knows ${missingText(first)}${more}.` : "No answer yet: a price is missing.",
    detail: doc.verdict.breakEven ? breakEvenText(doc.verdict.breakEven, exPerDiv) : null,
  };
}

// an owned start's label already says whose it is, so it is never put after "your"
const sellAsIs = (start: DocStart): string =>
  start.owned ? "Don't craft it: sell the item you own as it is." : `Don't craft this one: the ${start.label} sells for more as it is.`;

function skipDetail(doc: PlanDocument, start: DocStart | null, exPerDiv: number | null): string | null {
  if (!start || start.net === null) return null;
  const loss = money(Math.abs(start.net), exPerDiv);
  return doc.mode === "sell" ? `The best start, the ${start.label}, still loses ${loss} per base on average.` : null;
}

/** What a goal plan promises is a cost and a time, so both belong in the second sentence. */
function goalDetail(doc: PlanDocument, start: DocStart, exPerDiv: number | null): string | null {
  if (doc.mode !== "goal" || start.net === null) return null;
  const time = start.secondsPerItem === undefined ? "" : ` and ${duration(start.secondsPerItem)} of your time`;
  return `Then craft it: ${about(-start.net, exPerDiv)}${time} on average.`;
}

type Buying = NonNullable<PlanDocument["buying"]>;

/** The bow that settles buying: one like it where that is cheap enough, else the stronger one. */
export function reasonToBuy(buying: Buying): { ask: { value: number }; same: boolean } | null {
  // older documents looked at money alone
  if (buying.same && buying.same.value <= (buying.worthPaying ?? buying.craftCost)) return { ask: buying.same, same: true };
  return buying.stronger ? { ask: buying.stronger, same: false } : null;
}

function buyAnswer(doc: PlanDocument, start: DocStart | null, exPerDiv: number | null): Answer {
  const reason = doc.buying ? reasonToBuy(doc.buying) : null;
  const seconds = doc.buying?.craftSeconds;
  const time = seconds === undefined ? "" : ` and ${duration(seconds)}`;
  const cost = doc.buying ? `${money(doc.buying.craftCost, exPerDiv)}${time}` : null;
  const headline = reason
    ? `Don't craft this: buy ${reason.same ? "one like it" : "a stronger one"} for about ${money(reason.ask.value, exPerDiv)}. Crafting takes ${cost} on average.`
    : "Buy it finished: crafting it costs more than buying it.";
  const anyway = reason && start ? `If you craft anyway, start with a ${start.label}.` : null;
  return { tone: "buy", headline, detail: [anyway, uncheckedText(doc)].filter(Boolean).join(" ") || null };
}

function plainAnswer(doc: PlanDocument, exPerDiv: number | null): Answer {
  const start = chosenStart(doc);
  switch (doc.verdict.kind) {
    case "craft":
      if (!start) return { tone: "unknown", headline: "No answer yet: the plan names no start.", detail: null };
      return { tone: "craft", headline: start.owned ? "Craft on the item you own." : `Buy a ${start.label}, ${priceText(start, exPerDiv)}.`, detail: goalDetail(doc, start, exPerDiv) };
    case "sell-as-is":
      return { tone: "sell", headline: start ? sellAsIs(start) : "Don't craft it: sell it as it is.", detail: start?.net == null ? null : `It is worth ${about(start.worthPaying, exPerDiv)} as it stands.` };
    case "buy":
      return buyAnswer(doc, start, exPerDiv);
    case "skip":
      return { tone: "skip", headline: "Skip this craft: no start makes money.", detail: [skipDetail(doc, start, exPerDiv), uncheckedText(doc)].filter(Boolean).join(" ") || null };
    case "unknown":
      // only the finished price is missing: the craft is known, and the note on buying says the rest
      if (doc.buying?.decision === "not-measured" && start && start.net !== null) {
        // whether to craft at all is the note on buying's to say, so this only says how
        return { tone: "craft", headline: `To craft it, buy a ${start.label}, ${priceText(start, exPerDiv)}.`, detail: goalDetail(doc, start, exPerDiv) };
      }
      return unknownAnswer(doc, exPerDiv);
  }
}

const uncheckedText = (doc: PlanDocument): string | null =>
  doc.verdict.unchecked.length > 0 ? `Not checked, no price: ${doc.verdict.unchecked.join(", ")}.` : null;

type CloseCall = NonNullable<PlanDocument["closeCalls"]>[number];

/** A close call that keeps the start and only swaps the first move leaves the purchase settled. */
function onlyFirstMove(call: CloseCall, start: DocStart): boolean {
  if (call.changes) return call.changes.every((part) => part === "first-action");
  return call.start === start.label && call.first !== start.first.label;
}

const CAUSE: Record<NonNullable<CloseCall["cause"]>, string> = {
  odds: "if the odds are a bit different",
  price: "if prices move",
  "trade-time": "if buying and selling take more or less time",
  rule: "if a game rule nobody has proven works the other way",
};

/** What would have to be different, in the engine's terms where it says. */
function causeText(calls: readonly CloseCall[]): string {
  const said = [...new Set(calls.flatMap((c) => (c.cause ? [CAUSE[c.cause]] : [])))];
  return said.length > 0 ? said.join(" or ") : "with slightly different odds or rules";
}

export function answerOf(doc: PlanDocument, exPerDiv: number | null): Answer {
  const plain = plainAnswer(doc, exPerDiv);
  // a doubt about the start does not unsettle the advice to buy
  if (!isCloseCall(doc) || (plain.tone === "buy" && !doc.closeCalls?.some((c) => c.changes?.includes("verdict")))) return plain;
  const start = chosenStart(doc);
  const calls = doc.closeCalls ?? [];
  if (start && calls.every((c) => onlyFirstMove(c, start))) {
    const others = [...new Set(calls.map((c) => c.first))].join(" or ");
    const note = `What to buy is settled. The first orb is a close call: ${causeText(calls)}, ${others} beats ${start.first.label}.`;
    return { ...plain, detail: plain.detail ? `${plain.detail} ${note}` : note };
  }
  const lower = `${plain.headline.charAt(0).toLowerCase()}${plain.headline.slice(1)}`;
  const flips = "A small change in odds or prices gives a different answer; see “How sure is this”.";
  return { tone: "close", headline: `Close call: ${lower}`, detail: plain.detail ? `${plain.detail} ${flips}` : flips };
}
