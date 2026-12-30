import type { AffixSide } from "../../tools/craftmoves/catalog";
import { legalActions } from "./actions";
import { planChain, stepOf, type Chain, type Step } from "./chain";
import { flowOf, followed, layoutOf, type Layout, type Situation, type StepInput } from "./documentLayout";
import { prepOf, rollAgain, rounded, saleLabel, usedOf, withSockets } from "./documentSale";
import type { ItemWriter } from "./documentItems";
import type { Edge } from "./graph";
import { PER_HOUR } from "./handling";
import { choicesAt, type Route } from "./plan";
import type { DocItem, DocMod, DocStep, PlanDocument, STOPS } from "./planDocument";
import { optionOrder, type Exit } from "./solve";
import { SIDES, stateId } from "./state";
import type { EngineState, SlotToken } from "./types";

/** The solved plan of one start as an ordered list of steps that point at each other. */

type Stop = (typeof STOPS)[number];
type Plan = NonNullable<PlanDocument["plan"]>;

const STOP: Record<Exclude<Exit["kind"], "known">, Stop> = { sell: "sell", stop: "drop", use: "use", "new-base": "new-base", buy: "buy-finished" };

const MAX_OUTCOMES = 8;
/** A brief step leaves its results to `leads`, except that a player has to be told which mod to put a mark on: the one missing after it. */
const briefOutcomes = (kind: string | undefined): number => (kind === "mark" ? 1 : 0);
const MIN_OUTCOME = 0.005;
const MIN_LEAD = 0.002;
const MAX_LEADS = 24;

export const stopOf = (route: Route, state: number): Stop | null => {
  if (route.solution.policy[state]! >= 0) return null;
  const { kind } = route.solution.exits[state]!;
  if (kind === "known") throw new Error("craft engine: a document needs a plan solved to the end");
  return STOP[kind];
};

function addedMod(from: EngineState, to: EngineState): { side: AffixSide; token: SlotToken } {
  for (const side of SIDES) {
    const left = [...from[side].tokens];
    for (const token of to[side].tokens) {
      const at = left.indexOf(token);
      if (at < 0) return { side, token };
      left.splice(at, 1);
    }
  }
  throw new Error("craft engine: a reveal option adds no mod");
}

/** What to take at a reveal: the options in the order the plan takes them, and which of them beat paying for a fresh set. */
function choiceOf({ route, writer }: StepInput, state: number, e: Edge): DocStep["choose"] {
  if (!e.masks) return null;
  const { states } = route.world.graph;
  const { value, rate } = route.solution;
  const { order, kept } = optionOrder(e, value, rate);
  return order.map((i, n) => {
    const to = e.next[i]!;
    const { side, token } = addedMod(states[state]!, states[to]!);
    return { name: writer.optionName(token), mod: writer.mod(side, token), worth: rounded(value[to]!), keep: n < kept };
  });
}

const sum = (list: Iterable<number>): number => [...list].reduce((a, b) => a + b, 0);
function nextOf(i: StepInput, { idOf }: Layout, s: number): DocStep["outcomes"][number]["next"] {
  const { route } = i;
  const [stepId, prep, stop] = [idOf(s), prepOf(i, s), stopOf(route, s)];
  if (prep && (prep.sockets || prep.rolls.length > 0)) return { stepId, label: saleLabel(prep, stop === "use" ? "use" : "sell"), stop: stepId && prep.sockets ? null : stop };
  return { stepId, label: choicesAt(route.world.graph, route.solution, s)[0]!.label, stop };
}

interface GroupResult {
  g: number;
  p: number;
  /** The likeliest item of the group it leads to. */
  state: number;
}

/** The situations one use leads to: all, those the step lists, and of all the ones a player can go on from, by a line or by a step. */
function resultsOfGroup(i: StepInput, l: Layout, group: number): Record<"all" | "told" | "shown", GroupResult[]> {
  const all = [...flowOf(i, l.groups, l.uses, group)].map(([g, x]) => ({ g, p: x.share, state: x.state })).sort((a, b) => b.p - a.p);
  const shown = all.filter((x) => x.p >= MIN_LEAD && (l.idOf(x.state) != null || stopOf(i.route, x.state) != null)).slice(0, MAX_LEADS);
  return { all, told: all.filter((x) => l.idOf(x.state) != null || shown.includes(x)), shown };
}

/** Where a step leads, all its items and all their results counted, in the words of the situations they lead to. A result the document has nothing to say about is only counted. */
function leadsOf(i: StepInput, l: Layout, { group }: Situation): Pick<DocStep, "leads" | "otherLeads" | "noStep"> {
  const { route, writer } = i;
  const { all, told, shown } = resultsOfGroup(i, l, group);
  if (all.length === 0) return {};
  const noStep = rounded(Math.max(0, 1 - sum(told.map((x) => x.p))));
  return {
    leads: shown.map(({ g, p, state }) => ({ chance: rounded(p), when: l.groups.groups[g]!.rule ?? writer.item(route.world.graph.states[state]!).label, next: nextOf(i, l, state) })),
    otherLeads: rounded(Math.max(0, 1 - sum(shown.map((x) => x.p)))),
    ...(noStep > 0 ? { noStep } : {}),
  };
}

interface Result {
  item: EngineState;
  /** Where the plan keeps it. */
  to: number;
  p: number;
}

/**
 * What one use can leave, most likely first. The plan keeps one given-up rare for all that are worth
 * the same, so the items themselves come from the action: a player compares them with the one in hand.
 */
function resultsOf({ world: { graph, ctx } }: Route, state: number, { action }: Edge, step: Step): Result[] {
  const from = graph.states[state]!;
  const made = legalActions(ctx, from).find((a) => a.id === action.id)?.result;
  if (!made) throw new Error(`craft engine: ${action.id} is no longer legal on the item it was planned for`);
  const byItem = new Map<number, Result>();
  const add = (item: EngineState, to: number, p: number): void => void byItem.set(stateId(item), { item, to, p: p + (byItem.get(stateId(item))?.p ?? 0) });
  if (made.kind === "rolled") made.outcomes.forEach((o) => add(o.state, graph.index.get(stateId(o.state))!, o.p));
  // a reveal leaves the wanted mods alone, so none of its results is given up for want of them
  else step.to.forEach((to, k) => add(graph.states[to]!, to, step.p[k]!));
  return [...byItem.values()].sort((a, b) => b.p - a.p);
}

function groupText({ stats }: StepInput, { groups, uses }: Layout, { group, shown }: Situation): DocStep["group"] {
  const { rule, states } = groups.groups[group]!;
  if (rule == null) return undefined;
  // situations too rare for the walks are told by the odds alone
  const walked = states.some((s) => stats.perBase.has(s));
  const often = (s: number): number => (walked ? stats.perBase.get(s) ?? 0 : uses[s]!);
  const met = states.filter((s) => often(s) > 0);
  return { rule, items: Math.max(1, met.length), shownShare: rounded(often(shown) / Math.max(1e-12, sum(met.map(often)))) };
}

function stepAt(i: StepInput, l: Layout, at: Situation): DocStep {
  const { route, writer, valueOf, prices } = i;
  const { world: { graph }, solution: sol } = route;
  const state = at.shown;
  const edge = sol.policy[state]! < 0 ? null : graph.edges[state]![sol.policy[state]!]!;
  const step = edge && stepOf(edge, sol.value, sol.rate);
  const all = edge && step ? resultsOf(route, state, edge, step) : [];
  const shown = all.filter((x, k) => k < (at.brief ? briefOutcomes(edge?.action.kind) : MAX_OUTCOMES) && (x.p >= MIN_OUTCOME || k === 0));
  const [first, ...rest] = choicesAt(graph, sol, state);
  const { value: sale, ask } = valueOf(graph.states[state]!);
  const group = groupText(i, l, at);
  const perBase = l.visits.perBase.get(at.group) ?? sum(l.groups.groups[at.group]!.states.map((s) => l.uses[s]!));
  return {
    id: at.id,
    ...(at.brief ? { brief: true as const } : {}),
    reached: rounded(Math.min(1, l.visits.last.get(at.group) ?? 0)),
    reachedPerBase: rounded(Math.min(1, perBase)),
    ...(group ? { group } : {}),
    item: writer.item(graph.states[state]!),
    action: edge && step && {
      id: edge.action.id, kind: edge.action.kind, label: first!.label, cost: rounded(step.cost),
      materials: usedOf(edge.action.materials, prices),
      ...(step.rerolls > 0 && edge.action.reroll ? { reroll: { chance: rounded(step.rerolls), materials: usedOf(edge.action.reroll, prices) } } : {}),
    },
    stop: stopOf(route, state),
    worth: rounded(sol.value[state]!),
    sellNow: sale == null ? null : rounded(sale),
    ...(ask == null ? {} : { ask: rounded(ask) }),
    outcomes: shown.map(({ item, to, p }) => ({ chance: rounded(p), item: writer.item(item), next: nextOf(i, l, to) })),
    otherOutcomes: rounded(Math.max(0, sum(all.map((x) => x.p)) - sum(shown.map((x) => x.p)))),
    ...leadsOf(i, l, at),
    choose: edge && choiceOf(i, state, edge),
    alternatives: rest.slice(0, at.brief ? 0 : 3).map((a) => ({ id: a.id, label: a.label, worse: rounded(a.worse) })),
    ...rollAgain(i, state),
  };
}

export function documentPlan(input: StepInput): Plan {
  const { route, stats, writer, valueOf, finished } = input;
  const { states } = route.world.graph;
  const layout = layoutOf(input);
  const end = (s: number): { item: DocItem; sale: number | null; ask?: number } => {
    const { value, ask } = valueOf(states[s]!);
    return { item: writer.item(states[s]!), sale: value == null ? null : rounded(value), ...(ask == null ? {} : { ask: rounded(ask) }) };
  };
  const coveredOf = (met: ReadonlyMap<number, number>): number => rounded(Math.min(1, sum([...met].map(([s, n]) => (layout.idOf(s) ? n : 0))) / sum(met.values())));
  const listed = new Map(layout.steps.map(({ group }) => [group, new Set(resultsOfGroup(input, layout, group).shown.map((x) => x.g))] as const));
  const player = followed(input, layout.groups.groupOf, listed);
  const miss = stats.ends.find((e) => !finished(states[e.state]!));
  return {
    startId: route.start.id,
    timePricePerHour: rounded(route.solution.rate * PER_HOUR),
    steps: layout.steps.flatMap((x) => withSockets(input, x.shown, x.saleId, stepAt(input, layout, x))),
    covered: coveredOf(stats.visits),
    coveredPerBase: coveredOf(stats.perBase),
    strayShare: rounded(Math.min(1, player.perBase)),
    strayPerItem: rounded(Math.min(1, player.perItem)),
    unlistedPerItem: rounded(player.unlisted),
    ends: stats.ends.slice(0, 12).map((e) => ({ ...end(e.state), chance: rounded(e.share), finished: finished(states[e.state]!) })),
    finished: rounded(Math.min(1, stats.ends.reduce((n, e) => (finished(states[e.state]!) ? n + e.share : n), 0))),
    typicalMiss: miss ? end(miss.state) : null,
    walks: stats.walks,
  };
}

export const chainOf = (r: Route): Chain => planChain(r.world.graph, r.solution, [r.state]);
