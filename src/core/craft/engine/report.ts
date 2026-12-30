import type { CompiledTarget, ModClass } from "./compile";
import { FINISHED_ONE, type BuyComparison, type CraftCost, type FinishedSearch, type MeasuredAsk, type TimeWorth } from "./buyCompare";
import { stepOf } from "./chain";
import { rateOf } from "./effort";
import { HANDLING, PER_HOUR, type HandlingTimes } from "./handling";
import { choicesAt, type Alternative, type PlanInput, type Route } from "./plan";
import { bestPerBase, type StartFacts } from "./startFacts";
import type { Valuer } from "./prices";
import { slotInfo, SIDES } from "./state";
import { lastsAnHour, supplyFacts } from "./supply";
import type { EngineState } from "./types";
import type { CraftPlan, Verdict } from "./verdict";
import type { WalkStats } from "./walks";

/** The plan as plain text. No numbers are made here; everything printed was solved or injected. */

const LICH = { amanamu: "Amanamu", kurgal: "Kurgal", ulaman: "Ulaman" } as const;
const RARITY = { N: "white", M: "magic", R: "rare" } as const;

export const div = (n: number): string => `${n.toFixed(Math.abs(n) < 1 ? 2 : 1)} div`;
export const pct = (n: number): string => `${(n * 100).toFixed(n < 0.01 ? 2 : n < 0.1 ? 1 : 0)}%`;

/** Lich mods are named apart: the plan can treat them differently, and the item shows which it is. */
export const unwantedText = ({ lich, side }: ModClass): string => `unwanted ${lich ? "lich " : ""}${side}`;

function slotText(t: CompiledTarget, token: string): string {
  const i = slotInfo(token);
  if (i.kind === "mark") return `Forgemark (level ${i.floor}+)`;
  if (i.kind === "unrevealed") return `unrevealed mod${i.lich ? ` (${LICH[i.lich]})` : ""}`;
  const flags = [i.crafted ? "crafted" : "", i.desecrated ? "desecrated" : "", i.locked ? "fractured" : ""].filter(Boolean);
  const c = t.classes.get(i.classId)!;
  const name = c.role === "neutral" ? unwantedText(c) : c.label;
  return flags.length > 0 ? `${name} [${flags.join(", ")}]` : name;
}

export function describeItem(t: CompiledTarget, s: EngineState): string {
  const slots = SIDES.flatMap((side) => s[side].tokens.map((token) => slotText(t, token)));
  return [`${RARITY[s.rarity]}: ${slots.length > 0 ? slots.join(" + ") : "no mods"}`, ...runesIn(s).map((r) => `${r} socketed`), ...(s.rarity === "R" ? [socketsText(s)] : [])].join("; ");
}

/** Crafting runes that stay in the item: each changes what it can hold. */
export const runesIn = (s: EngineState): string[] => [...(s.craftedCap > 1 ? ["Astrid's Creativity"] : []), ...(s.maxSuffix > 3 ? ["Serle's Triumph"] : [])];

export const socketsText = ({ sockets }: EngineState): string => (sockets === 0 ? "no free socket" : sockets === 1 ? "one free socket" : `${sockets} free sockets`);

const range = ({ value, low, high }: Pick<MeasuredAsk, "value" | "low" | "high">): string => (low === high ? div(value) : `${div(value)} (${div(low)} to ${div(high)})`);
function listed({ quote }: FinishedSearch): string {
  if (quote.status !== "priced") return "";
  const sample = quote.sellers == null ? "" : `, ${quote.sellers} sellers read${quote.matched == null ? "" : ` of ${quote.matched.toLocaleString("en-US")} listings`}`;
  return `${sample}, on ${new Date(quote.capturedAt).toISOString().slice(0, 10)}`;
}
/** Differences a player would not care about. */
const SOME_MONEY = 0.05;

const quoted = (list: readonly string[]): string => all(list.map((x) => `"${x}"`));
const all = (list: readonly string[]): string => (list.length < 2 ? list.join() : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]!}`);
const whole = (n: number): string => Math.round(n).toLocaleString("en-US");

const fromText = (from: readonly FinishedSearch[]): string => (from.length > 1 ? `two searches it lies between, ${from.map((s) => `"${s.label}"${listed(s)}`).join(" and ")}` : `the search "${from[0]!.label}"${listed(from[0]!)}`);

/** What a search left open: a hit can do the damage it asked for without the mods the goal names. */
const unaskedText = (mods: readonly string[]): string => (mods.length === 0 ? "" : `. The search did not ask for ${quoted(mods)}, so it also finds items without ${mods.length === 1 ? "it" : "them"}`);

/** Money, time and both together: buying is decided on the last, and the player sees what it is made of. */
const costText = ({ cost, seconds, withTime }: CraftCost, { rate }: TimeWorth): string =>
  `${div(cost)} and ${hours(seconds)} of your time${rate === 0 ? "" : `, ${div(withTime)} together at ${div(rate * PER_HOUR).replace(".0 ", " ")} an hour`}`;

/** What to buy and why, with the plan's own item and the plain one beside it. */
function buyText(buying: BuyComparison, price: number): string {
  const { dps, plain, same, stronger, time } = buying;
  const isSame = same != null && same.value === price;
  const what = isSame ? "the finished item" : `a stronger one, "${stronger!.search.label}",`;
  const parts = [`BUY ${what} for about ${div(price)}. Crafting one with these steps costs ${costText(buying, time)}, on average, and it has about ${whole(dps.typical)} physical DPS`];
  if (plain) parts.push(plain.worthPaying >= price ? `Even one that just meets the goal, with about ${whole(plain.dps.typical)}, costs ${costText(plain, time)}, to craft` : `One that just meets the goal costs less to craft, ${costText(plain, time)}, but has only about ${whole(plain.dps.typical)}`);
  if (time.rate > 0) parts.push(`Buying takes about ${hours(time.buying)}, which is counted too`);
  return `${parts.join(". ")}${isSame ? "" : unaskedText(stronger!.unasked)}`;
}

/** Nobody knows what buying costs: the price from which each craft would be the better deal. */
function openText(buying: BuyComparison | null, breakEven: number): string {
  if (!buying) return `NO VERDICT: nobody measured what one like it costs to buy. Craft only if one like it costs more than ${div(breakEven)}`;
  const { plain, time } = buying;
  const minute = time.rate === 0 ? "" : `. The ${hours(time.buying)} that buying takes ${time.buying < 90 ? "is" : "are"} already taken off`;
  if (!plain) return `NO VERDICT: nobody measured what one like it costs to buy. Craft only if one like it costs more than ${div(breakEven)}: crafting it takes ${costText(buying, time)}${minute}`;
  return `NO VERDICT: nobody measured what one like it costs to buy. If you only want what the goal asks for, craft only if one like that costs more than ${div(breakEven)} to buy: crafting it takes ${costText(plain, time)}. These steps make a better one: follow them only if one with about ${whole(buying.dps.typical)} physical DPS costs more than ${div(buying.worthPaying)}: it takes ${costText(buying, time)}${minute}`;
}

/** The finished weapon against what is for sale, each price for what it was measured on. */
export function buyingText(buying: BuyComparison): string {
  const { dps, notInDps, plain, same, floor, missing, stronger, time } = buying;
  const parts = [`The finished item has about ${whole(dps.typical)} physical DPS on average with runes in its free sockets, ${whole(dps.low)} to ${whole(dps.high)} in eight cases out of ten, and crafting it takes ${costText(buying, time)}, the runes included`];
  if (notInDps.length > 0) parts.push(`only its physical damage is counted: what it does with ${quoted(notInDps)} comes on top and is not in that figure`);
  if (plain) parts.push(`one that just meets the goal takes ${costText(plain, time)}, and has about ${whole(plain.dps.typical)} physical DPS, ${whole(plain.dps.low)} to ${whole(plain.dps.high)}`);
  if (same) parts.push(`one like it is asked at ${range(same)}, read from ${fromText(same.from)}`);
  else {
    parts.push(`nobody measured what one like it costs${floor || missing.length === 0 ? "" : `: no search covers an item with ${quoted(missing)} at that physical DPS`}`);
    if (floor) parts.push(`with the same physical DPS${missing.length > 0 ? ` but without ${quoted(missing)}` : ""} it is asked at ${range(floor)}, read from ${fromText(floor.from)}: one like it costs at least about that`);
  }
  if (stronger) parts.push(`a stronger one, "${stronger.search.label}", is asked at ${range(stronger)}${listed(stronger.search)}. ${Math.round(100 * stronger.beats)}% of the finished ones have no more physical DPS than that${unaskedText(stronger.unasked)}`);
  return `${parts.join(". ").replace(/\. ([a-z])/g, (_, c: string) => `. ${c.toUpperCase()}`)}.`;
}

export function verdictText(v: Verdict, goal: PlanInput["goal"], buying: BuyComparison | null = null): string {
  const missing = (list: readonly string[]): string => (list.length > 6 ? `${list.slice(0, 6).join("; ")} and ${list.length - 6} more` : list.join("; "));
  const open = (list: readonly string[]): string => (list.length === 0 ? "" : `. NOT CHECKED: whether ${missing(list)}, which nobody priced, would change that; with them there are too many items to solve`);
  switch (v.kind) {
    case "craft":
      return goal === "sell" ? `CRAFT, starting with ${v.route.start.label}: expected profit ${profitText(v.route)}` : `CRAFT, starting with ${v.route.start.label}: expected cost ${spentText(v.route)}`;
    case "sell-as-is":
      return `SELL ${v.route.start.label} AS IT IS for about ${div(v.route.value)}: no craft from here is worth more`;
    case "buy":
      if (buying) return `${buyText(buying, v.price)}${v.unchecked.length === 0 ? "" : `. Nobody has a price for ${all(v.unchecked)}, so whether crafting with that is cheaper is not known`}`;
      return `BUY the finished item for about ${div(v.price)}: crafting costs more on average${open(v.unchecked)}`;
    case "skip":
      return `DO NOT CRAFT THIS: the best start (${v.route.start.label}) loses ${div(-v.route.net!)} per attempt${open(v.unchecked)}`;
    case "unknown":
      if (goal === "own-use" && v.breakEven?.of === FINISHED_ONE) return openText(buying, v.breakEven.value);
      return `NO VERDICT, unknown: ${missing(v.missing)}${v.breakEven ? `. Break-even: ${v.breakEven.of} at ${div(v.breakEven.value)}` : ""}`;
  }
}

/** Money and time are said apart, also where the plan weighs them together. */
export const spentText = ({ spent }: Route): string => `${div(spent!.money)} and ${hours(spent!.seconds)} of handling${spent!.extras > 0 ? `, for an item worth ${div(spent!.extras)} more to you than the plainest finished one, on average` : ""}`;

/** The same for the player, as a sentence. */
export const expectedText = ({ spent }: Route): string => `On average a finished item costs ${div(spent!.money)} and ${hours(spent!.seconds)} of handling.${spent!.extras > 0 ? ` It is then worth about ${div(spent!.extras)} more to you than the plainest one that meets the goal.` : ""}`;

/** A start that costs less money than the chosen one, and why it was not chosen: a player may see his time differently. */
function savingText(best: Route, routes: readonly Route[]): string {
  const { spent, start } = best;
  const [cheaper] = routes.flatMap((r) => (r.net != null && r.spent != null && !r.start.owned && r.spent.money < spent!.money - SOME_MONEY ? [{ start: r.start, spent: r.spent }] : [])).sort((a, b) => a.spent.money - b.spent.money);
  if (!cheaper) return "";
  const but = cheaper.spent.seconds > spent!.seconds ? "but more time" : "but makes an item worth less to you";
  return ` Starting with the ${cheaper.start.label} costs less money ${but}: ${div(cheaper.spent.money)} and ${hours(cheaper.spent.seconds)}, against ${div(spent!.money)} and ${hours(spent!.seconds)} with the ${start.label}.`;
}

/** Own use: what the steps aim for, and that they are the cheapest with time counted, which is not the same as in money. */
export function aimText({ buying, routes }: CraftPlan, best: Route): string {
  const { rate } = best.solution;
  const plain = buying?.plain;
  const terms = rate === 0 ? "" : `With your time counted at ${div(rate * PER_HOUR).replace(".0 ", " ")} an hour, `;
  const start = (s: string): string => (terms ? terms + s : s.charAt(0).toUpperCase() + s.slice(1));
  // where better versions have a worth, the chosen way is the best buy and not always the cheapest
  const found = best.spent!.extras > 0 ? "these steps leave you best off of all the ways tried, what a better item is worth to you included." : "these steps are the cheapest of all the ways tried.";
  if (!plain) return `${start(found)}${savingText(best, routes)}`;
  return `These steps aim for a better item than the goal asks for: ${costText(buying, buying.time)}, for about ${whole(buying.dps.typical)} physical DPS. ${start("the cheapest way")} to one that just meets the goal takes ${costText(plain, buying.time)}, for about ${whole(plain.dps.typical)}.${savingText(best, routes)}`;
}

/** Why the ways to start stand in this order, and which of them looks better by another figure. */
export function rankingText(routes: readonly Route[], best: Route): string | null {
  const paying = routes.filter((r) => r.earnings && !r.start.owned && r.net! > 0 && r.earnings.sold > 0);
  if (!paying.includes(best) || paying.length < 2) return null;
  const perSale = (r: Route): number => r.net! / r.earnings!.sold;
  const timeOf = (r: Route): string => hours(r.earnings!.seconds / r.earnings!.sold);
  const top = (of: (r: Route) => number): Route => paying.reduce((a, b) => (of(b) > of(a) ? b : a));
  const others = [{ what: "base", r: top((r) => r.net!), of: (r: Route) => r.net! }, { what: "sale", r: top(perSale), of: perSale }].filter(({ r }) => r !== best);
  const instead = others.map(({ what, r, of }) => ` Per ${what} the ${r.start.label} leaves more, ${div(of(r))} against ${div(of(best))}, but ${what === "sale" ? `takes ${timeOf(r)} a sale instead of ${timeOf(best)}` : "it takes longer"}.`);
  return `The ways to start are ranked by profit for your time: what a sale leaves, divided by the time you spend buying, crafting and selling for it.${instead.join("")}`;
}

const minutes = (n: number): string => `${n} minute${n === 1 ? "" : "s"}`;
const hours = (seconds: number): string => (seconds < 5400 ? minutes(Math.max(1, Math.round(seconds / 60))) : `${(seconds / PER_HOUR).toFixed(1)} hours`);

/** Per base and per sale first: an hour's profit is only said where the listed bases last that long, or nobody read them. */
export function profitText(r: Route): string {
  if (!r.earnings || r.start.owned || r.net! <= 0) return `${div(r.net!)} per base`;
  const each = `${div(r.net!)} per base, ${div(r.net! / r.earnings.sold)} per sale`;
  return lastsAnHour(r) === false ? `${each}${supplyText(r)}` : `${each}, ${div(rateOf(r.earnings) * PER_HOUR)} per hour of handling`;
}

function supplyText(r: Route): string {
  const f = supplyFacts(r)!;
  return `; ${f.worthBuying} of the ${f.read} cheapest listings${f.matched == null ? "" : ` (${f.matched.toLocaleString("en-US")} in all)`} asked less than such a base is worth, together ${div(f.total)} profit in ${hours(f.hours * PER_HOUR)} of handling. What the others ask is not known`;
}

const factsText = (f: StartFacts): string =>
  `needs ${div(f.moneyNeeded.mean)} ${f.perDiv == null ? "for one item" : "to the first sale"}, ${div(f.moneyNeeded.eightInTen)} covers eight in ten; ${f.perDiv == null ? "" : `${div(f.perDiv)} profit per div spent; `}${f.basesPerFinished == null ? "never makes a finished item" : `${f.basesPerFinished.toFixed(1)} base(s) per finished item`}`;

function startLines(r: Route, plan: CraftPlan): string[] {
  const facts = plan.facts.find((f) => f.startId === r.start.id);
  if (!r.solution.feasible && r.net == null) return [`    ${r.start.label}: ${r.price == null ? "price unknown" : `costs ${div(r.price)}`}, but nothing with a price leads from it to the goal`];
  const result = r.net == null ? "" : `, ${r.earnings ? `result ${profitText(r)}` : `takes ${spentText(r)}`}`;
  return [
    `  ${r === plan.best ? "*" : " "} ${r.start.label}: ${r.price == null ? "price unknown" : `costs ${div(r.price)}`}, worth ${div(r.value)} to start from${result}; first: ${r.first.label}`,
    ...(facts ? [`      ${factsText(facts)}`] : []),
  ];
}

function timeText({ click, reveal, buy, sell }: HandlingTimes): string {
  return `Handling times assumed: ${click} s per currency use, ${reveal} s per reveal, ${buy} s to buy a base, ${sell} s to sell an item. Waiting for a buyer is not counted.`;
}

const altText = (list: readonly Alternative[]): string => list.map((a) => `${a.label} (${div(a.worse)} worse)`).join("; ");

export interface StepLine {
  item: string;
  share: number;
  action: string;
  cost: number | null;
  value: number;
  sale: number | null;
  alternatives: readonly Alternative[];
  next: ReadonlyArray<{ item: string; p: number }>;
}

/** The items most attempts pass through, each with what to do there. */
export function stepLines(plan: Pick<CraftPlan, "best" | "stats">, valueOf: Valuer, limit: number): StepLine[] {
  if (!plan.best || !plan.stats) return [];
  const { graph, ctx } = plan.best.world;
  const sol = plan.best.solution;
  const name = (i: number): string => describeItem(ctx.target, graph.states[i]!);
  return [...plan.stats.visits].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([i, share]) => {
    const [first, ...rest] = choicesAt(graph, sol, i);
    const edge = sol.policy[i]! < 0 ? null : graph.edges[i]![sol.policy[i]!]!;
    const step = edge && stepOf(edge, sol.value, sol.rate);
    const next = step ? [...step.to].map((to, k) => ({ item: name(to), p: step.p[k]! })).sort((a, b) => b.p - a.p).slice(0, 4) : [];
    return { item: name(i), share, action: first!.label, cost: step?.cost ?? null, value: sol.value[i]!, sale: valueOf(graph.states[i]!).value, alternatives: rest.slice(0, 2), next };
  });
}

function stepText(l: StepLine, n: number): string[] {
  return [
    `${String(n + 1).padStart(3)}. ${l.item}   (${pct(l.share)} of attempts)`,
    `     do: ${l.action}${l.cost == null ? "" : `, ${div(l.cost)}`}. Worth ${div(l.value)}${l.sale == null ? ", nothing if sold now" : `, ${div(l.sale)} if sold now`}`,
    ...(l.next.length > 1 ? [`     then: ${l.next.map((x) => `${pct(x.p)} ${x.item}`).join(" | ")}`] : []),
    ...(l.alternatives.length > 0 ? [`     instead: ${altText(l.alternatives)}`] : []),
  ];
}

function closeCallText(calls: CraftPlan["closeCalls"]): string {
  if (calls == null) return "Close call: not checked";
  if (calls.length === 0) return "Not a close call: odds halved or doubled, every open rule read the other way and trading twice as fast or slow keep the start, the first step and the verdict";
  return `CLOSE CALL, the answer changes with: ${calls.map((c) => `${c.label} -> ${c.start}, ${c.first}${c.turns ? ` (then ${c.turns})` : ""}`).join(" | ")}`;
}

function bestLines(input: PlanInput, plan: CraftPlan, best: Route, stats: WalkStats, steps: number): string[] {
  const { ctx: { target }, graph } = best.world;
  const valueOf = input.valuer(target);
  return [
    "",
    `Up to ${input.goal === "sell" ? "one sale" : "one finished item"} (${stats.walks.toLocaleString("en-US")} simulated walks of the plan from: ${best.start.label}):`,
    `  spend ${div(stats.meanSpend)} on average, ${div(stats.budget80)} covers eight in ten; ${stats.meanBases.toFixed(1)} base(s)`,
    `  full hit ${pct(stats.fullHit)}; a typical miss is worth ${stats.typicalMiss == null ? "nothing to report" : div(stats.typicalMiss)}`,
    ...stats.ends.slice(0, 5).map((e) => `  ends ${pct(e.share)}: ${describeItem(target, graph.states[e.state]!)}, ${div(valueOf(graph.states[e.state]!).value ?? 0)}`),
    "",
    `First step instead: ${altText(plan.alternatives.slice(0, 4))}`,
    closeCallText(plan.closeCalls),
    "",
    ...(best.solution.rate > 0 ? [`Every second of handling is charged ${div(best.solution.rate * PER_HOUR)} per hour below, ${input.goal === "sell" ? "what this plan earns" : "as asked for"}.`] : []),
    ...(steps > 0 ? ["Steps, most travelled first:", ...stepLines(plan, valueOf, steps).flatMap(stepText)] : []),
  ];
}

/** What the sale values leave out and what they take for granted. */
export const UNPRICED_NOTE = "Items and rolls below the lowest price anybody measured count as worth nothing. All sale values start from asks, not from completed sales, so the real result can be better or worse.";

/** Selling the misses as an option beside the plan: the same steps, with what it adds and what has to be paid first. */
export function resaleText({ spent }: Route, facts: StartFacts, share: number): string {
  const { money, seconds, misses } = spent!;
  if (misses.money === 0) return "OPTION, sell the misses: none of them is worth the time of selling it.";
  return `OPTION, sell the misses at ${Math.round(share * 100)}% of the ask: they bring ${div(misses.money)} for another ${hours(misses.seconds)} of handling, which leaves ${div(money - misses.money)} to pay. Without selling them the item costs ${div(money)}. That much has to be there first either way: ${div(facts.moneyNeeded.mean)} on average, ${div(facts.moneyNeeded.eightInTen)} covers eight in ten.`;
}

export function planText(input: PlanInput, plan: CraftPlan, steps = 16): string {
  const { best, stats, routes } = plan;
  const other = bestPerBase(routes, best);
  const lines = [verdictText(plan.verdict, input.goal, plan.buying), ...(plan.buying ? [buyingText(plan.buying)] : []), "", "Ways to start:", ...routes.flatMap((r) => startLines(r, plan))];
  if (other) lines.push(`Most profit per base, but less per hour: ${other.start.label}, ${div(other.net!)} per base`);
  lines.push(timeText(input.times ?? HANDLING));
  if (best && stats) lines.push(...bestLines(input, plan, best, stats, steps));
  if (input.goal === "sell") lines.push("", UNPRICED_NOTE);
  if (plan.unpriced.length > 0) lines.push("", `Left out, no price: ${plan.unpriced.join(", ")}`);
  return lines.join("\n");
}
