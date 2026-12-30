import type { CraftCatalog } from "../../../tools/craftmoves/catalog";
import { compileTarget, type CompiledTarget } from "../compile";
import type { CraftGoalInput } from "../goal";
import { buildGoalWorlds, type GoalWorlds } from "../goalPlan";
import { StateCapError } from "../graph";
import { bestRoute, choicesAt, solveRoutes, type Alternative, type PlanInput, type Route, type StartOption, type World } from "../plan";
import { assumedPrice, costOf, type MaterialPrices } from "../prices";
import { describeItem } from "../report";
import { COST_BOUND, type RestartSolution } from "../restart";
import { stateId } from "../state";
import type { TargetSpec } from "../target";
import type { EngineState } from "../types";
import { caseGoal, type CaseGoal } from "./caseGoal";
import { basesOf, readGoalDecision, type GoalRead, type Position, type Reader } from "./goalReading";
import { checkPlan, illegalChoice, type PlanCheck } from "./legality";
import { judgeReroll, rerollAt } from "./reveal";
import { isTie, NOISE_DIV, PRICE_UNCERTAINTY } from "./rules";
import { row, together, type Choice, type Compared, type Row, type Verdict } from "./row";
import type { CraftCase } from "./schema";
import { actionWorth, nextOf, stageOf } from "./score";
import { statedPrices, usedIn, withStated } from "./statedPrices";

/**
 * Scores an expert's decisions on what the expert set out to make: what does it still cost to finish,
 * by the engine's choice and by the expert's, each followed by the engine's best play? No sale price
 * is needed and none is used: a miss brings nothing, for either side.
 */

/** Everything needed to play both choices out. */
export interface Play {
  world: World;
  solution: RestartSolution;
  state: EngineState;
  /** Null: the engine gives the item up. */
  engineId: string | null;
  expertId: string;
  /** Omens the expert paid for without an effect. */
  wasted: number;
  next: Route | null;
  prices: MaterialPrices;
}

/** A decision is either scored here or handed to the sale prices. */
export type GoalDecision = { n: number; row: Row; play: Play | null } | { n: number; sale: string };

export interface GoalScoreInput {
  cat: CraftCatalog;
  weights: PlanInput["weights"];
  prices: MaterialPrices;
  stateCap: number;
  /** Worth of a second of the player's handling. */
  timePrice: number;
  base: string;
  /** Bases on sale today, in the words of a target. */
  marketStarts: (targetAt: (ilvl: number) => CompiledTarget) => readonly StartOption[];
}

export interface GoalCaseScore {
  wanted: readonly string[];
  notes: readonly string[];
  derived: CaseGoal["derived"];
  detail: string;
  /** The way from the case's own base where there is one, else the cheapest: what a bill is compared with. */
  route: Route | null;
  /** What starting over costs, and with what. */
  restart: string;
  /** The case's own prices where it states them, today's otherwise. */
  prices: MaterialPrices;
  decisions: readonly GoalDecision[];
  plan: PlanCheck;
}

const FULL_ILVL = 82;
const FREE = assumedPrice(0, "the item is already there");
/** For a goal that does not fit the usual cap at any detail: better a slow score than hard decisions left out. */
const LAST_STATE_CAP = 1_500_000;

function worldsOf(input: GoalScoreInput, goal: CraftGoalInput, prices: MaterialPrices, startsOf: (spec: TargetSpec) => readonly StartOption[]): GoalWorlds {
  const at = (stateCap: number): GoalWorlds => buildGoalWorlds(input.cat, goal, { cat: input.cat, weights: input.weights, prices, stateCap }, startsOf);
  try {
    return at(input.stateCap);
  } catch (e) {
    if (!(e instanceof StateCapError) || input.stateCap >= LAST_STATE_CAP) throw e;
    const made = at(LAST_STATE_CAP);
    return { ...made, leftOut: [...made.leftOut, `the goal does not fit the usual ${input.stateCap} items at any level of detail, and was planned with ${LAST_STATE_CAP}`] };
  }
}

export interface GoalReading {
  wanted: CaseGoal;
  made: GoalWorlds;
  read: readonly GoalRead[];
  bases: readonly StartOption[];
  prices: MaterialPrices;
  stated: ReadonlyMap<string, unknown>;
}

const statesOf = (read: readonly GoalRead[]): EngineState[] =>
  read.flatMap((r) => {
    if (r.kind === "compare") return r.positions.flatMap((p) => [p.state, ...(p.match.kind === "found" ? nextOf(p.match.action) : [])]);
    return r.kind === "unscorable" && r.solve ? r.about.map((x) => x.state) : [];
  });

/** Reading only: the goal, the items and the bases, with no plan solved and nothing scored. */
export function readGoal(input: GoalScoreInput, c: CraftCase): GoalReading | { why: string } {
  const ilvl = c.ilvl ?? FULL_ILVL;
  const wanted = caseGoal(input.cat, c, input.base, ilvl);
  if ("why" in wanted) return wanted;
  const stated = statedPrices(c, input.prices);
  const prices = withStated(input.prices, stated);
  let [read, bases]: [GoalRead[], StartOption[]] = [[], []];
  const made = worldsOf(input, wanted.goal, prices, (spec: TargetSpec) => {
    const at = (level: number): CompiledTarget => compileTarget({ cat: input.cat, spec: { ...spec, ilvl: level }, weights: input.weights });
    const reader: Reader = { c, cat: input.cat, full: at(FULL_ILVL), own: at(ilvl), prices };
    read = c.decisions.map((d) => readGoalDecision(reader, d));
    bases = basesOf(reader, input.marketStarts(() => reader.own));
    const items = [...new Map(statesOf(read).map((s) => [stateId(s), s])).values()].map((state, i): StartOption => ({ id: `item-${i}`, label: "an item of the case", ilvl, state, price: FREE, owned: true }));
    return [...bases, ...items];
  });
  return { wanted, made, read, bases, prices, stated };
}

/** The solved plan of the case. */
interface View {
  world: World;
  prices: MaterialPrices;
  sol: RestartSolution;
  routes: readonly Route[];
}

function viewOf(input: GoalScoreInput, g: GoalReading): View {
  const [world] = [...g.made.worlds.values()] as [World];
  // one item stands for all of them: an owned item's plan covers every item of the graph
  const item = g.made.starts.find((s) => s.owned) ?? null;
  const starts = [...(item ? [item] : []), ...g.bases];
  const plan: PlanInput = { cat: input.cat, spec: { ...g.made.spec, ilvl: world.ilvl }, weights: input.weights, prices: g.prices, starts, goal: "own-use", rate: input.timePrice, valuer: () => () => ({ value: 0, unknown: [] }) };
  const routes = solveRoutes(plan, new Map([[world.ilvl, world]]));
  const sol = (item ? routes.find((r) => r.start.owned) : bestRoute(routes))?.solution;
  if (!sol) throw new Error("craft score: neither an item nor a base to plan from");
  return { world, prices: g.prices, sol, routes: routes.filter((r) => !r.start.owned) };
}

interface Judged {
  verdict: Verdict;
  compared: Compared | null;
  engine: Choice | null;
  expertId: string | null;
  notes: readonly string[];
  play: Play | null;
}

interface Costs {
  /** To finish after giving the item up right now. */
  giveUp: number;
  engine: Alternative;
  engineCost: number;
  expertId: string;
  expertCost: number;
  /** Price of the materials of both first moves: what a wrong exchange price can shift. */
  materials: number;
}

/**
 * With no priced way from any base to the goal the engine puts starting over at its upper bound. Every
 * cost of the case then rests on that made-up number, so nothing is compared.
 */
const noWay = (v: View): string | null =>
  v.sol.restart > -COST_BOUND ? null : `no priced way from a base to this goal for under ${COST_BOUND} div, so nobody knows what giving an item up costs; without a price: ${v.world.graph.unpricedNames.join(", ") || "nothing on the way"}`;

function costsOf(v: View, p: Position): Costs | string {
  if (p.match.kind !== "found") throw new Error("craft score: an action that was not found");
  const why = noWay(v);
  if (why) return why;
  const state = v.world.graph.index.get(stateId(p.state))!;
  const [engine] = choicesAt(v.world.graph, v.sol, state) as [Alternative];
  const { action, wasted } = p.match;
  const worth = actionWorth(v.world, v.sol, { prices: v.prices }, action);
  if (worth == null) return "a material of the expert's action has no price";
  const mine = v.world.graph.edges[state]!.find((e) => e.action.id === engine.id)?.cost ?? 0;
  return { giveUp: -v.sol.exits[state]!.value, engine, engineCost: -engine.value, expertId: action.id, expertCost: wasted - worth, materials: mine + wasted + costOf(v.prices, action.materials).known };
}

const EXITS = ["new-base", "use", "stop", "buy"];

function playOf(v: View, p: Position, c: Costs): Play {
  return { world: v.world, solution: v.sol, state: p.state, engineId: EXITS.includes(c.engine.id) ? null : c.engine.id, expertId: c.expertId, wasted: p.match.kind === "found" ? p.match.wasted : 0, next: bestRoute(v.routes), prices: v.prices };
}

/** Same action or a real tie is all that counts; with nothing at stake, another action is a difference. */
function compareCosts(v: View, p: Position, c: Costs): Judged {
  const gap = c.expertCost - c.engineCost;
  const compared: Compared = { engine: c.engineCost, expert: c.expertCost, gap };
  const made = (verdict: Verdict, notes: readonly string[] = [], play: Play | null = null): Judged => ({ verdict, compared, engine: c.engine, expertId: c.expertId, notes, play });
  if (c.engine.id === c.expertId) return made({ kind: "agree", how: "same action" });
  const cheaper = gap < -NOISE_DIV ? [`expert cheaper by ${(-gap).toFixed(2)} div`] : [];
  const nothing = isTie(c.giveUp, c.engineCost);
  if (isTie(c.engineCost, c.expertCost) && !nothing) return made({ kind: "agree", how: "tie" }, cheaper);
  const why = isTie(c.engineCost, c.expertCost) ? "nothing at stake, and another action" : gap < 0 ? "the expert's move is cheaper: the engine's search misses it" : "the engine reckons its own move cheaper";
  const notes = [...cheaper, ...(nothing ? ["giving the item up costs as good as the same"] : []), ...(Math.abs(gap) <= PRICE_UNCERTAINTY * c.materials ? [`a ${PRICE_UNCERTAINTY * 100}% error in the two moves' material prices could close the gap`] : [])];
  return made({ kind: "differ", why }, notes, playOf(v, p, c));
}

function judge(v: View, p: Position, reroll: boolean | null | undefined): Judged {
  const c = costsOf(v, p);
  const state = v.world.graph.index.get(stateId(p.state))!;
  if (typeof c === "string") return { verdict: { kind: "unscorable", why: c }, compared: null, engine: choicesAt(v.world.graph, v.sol, state)[0]!, expertId: p.match.kind === "found" ? p.match.action.id : null, notes: [], play: null };
  const again = reroll !== undefined && c.engine.id === "reveal" ? rerollAt(v.world.graph, v.sol, state) : null;
  return again ? { ...judgeReroll(again, reroll!, (value) => -value), play: null } : compareCosts(v, p, c);
}

const blankOf = (r: GoalRead): Pick<Row, "n" | "by" | "expert"> => ({ n: r.d.n, by: r.kind === "start" ? "base" : "cost", expert: { text: r.d.action.do, id: null, reason: r.d.reason } });

/** Which base to buy: the case's own at its own price against the others. Another base is a difference. */
function startRow(r: GoalRead, v: View): Row {
  const own = v.routes.find((x) => x.start.id === "case-base" && x.net != null);
  const best = bestRoute(v.routes);
  const blank = { ...blankOf(r), stage: "base" as const, item: null };
  if (!own || !best) return row({ ...blank, verdict: { kind: "unscorable", why: "buys a base whose price the case does not state" }, engine: best ? { id: best.start.id, label: `start from ${best.start.label}` } : null });
  const why = noWay(v);
  if (why) return row({ ...blank, verdict: { kind: "unscorable", why } });
  const made = { ...blank, expert: { ...blank.expert, id: "case-base" }, engine: { id: best.start.id, label: `start from ${best.start.label}` }, stated: ["the base"] };
  if (v.routes.filter((x) => x.net != null).length < 2) return row({ ...made, verdict: { kind: "forced", why: "no other base has a price" } });
  const compared: Compared = { engine: -best.net!, expert: -own.net!, gap: best.net! - own.net! };
  return row({ ...made, compared, verdict: best === own ? { kind: "agree", how: "same action" } : { kind: "differ", why: "another base" } });
}

/** An item nothing is compared on: the engine's choice is still said, where the plan covers it. */
function refusedRow(r: Extract<GoalRead, { why: string }>, v: View): Row {
  const state = r.about[0]?.state;
  const at = state ? v.world.graph.index.get(stateId(state)) : undefined;
  const engine = at == null ? null : choicesAt(v.world.graph, v.sol, at)[0]!;
  const t = v.world.ctx.target;
  return row({ ...blankOf(r), verdict: { kind: "unscorable", why: r.why }, engine, illegal: state && engine ? illegalChoice(t, state, engine.id) : null, item: state ? describeItem(t, state) : null, stage: state ? stageOf(state) : null, assumed: r.about[0]?.assumed ?? [] });
}

function decisionOf(r: GoalRead, v: View, stated: ReadonlyMap<string, unknown>): GoalDecision {
  const { n } = r.d;
  if (r.kind === "start") return { n, row: startRow(r, v), play: null };
  if (r.kind === "sale") return { n, sale: r.why };
  if (r.kind === "unscorable") return { n, row: refusedRow(r, v), play: null };
  const judged = r.positions.map((p) => judge(v, p, r.reroll));
  const { verdict, compared, from, at } = together(judged);
  const p = r.positions[at]!;
  const t = v.world.ctx.target;
  const illegal = judged.map((j, i) => (j.engine ? illegalChoice(t, r.positions[i]!.state, j.engine.id) : null)).find((x) => x != null) ?? null;
  const blank = blankOf(r);
  const made = row({ ...blank, verdict, compared, engine: from.engine, notes: from.notes, illegal, expert: { ...blank.expert, id: from.expertId }, item: describeItem(t, p.state), stage: stageOf(p.state), stated: usedIn(r.d).filter((id) => stated.has(id)), assumed: p.assumed });
  return { n, row: made, play: verdict.kind === "differ" ? from.play : null };
}

export function scoreCaseOnGoal(input: GoalScoreInput, c: CraftCase): GoalCaseScore | { why: string } {
  const g = readGoal(input, c);
  if ("why" in g) return g;
  const v = viewOf(input, g);
  const best = bestRoute(v.routes);
  return {
    wanted: g.made.spec.classes.map((x) => x.label), notes: [...g.wanted.notes, ...g.made.leftOut], derived: g.wanted.derived, detail: g.made.detail,
    route: noWay(v) ? null : v.routes.find((r) => r.start.id === "case-base" && r.net != null) ?? best,
    restart: noWay(v) ? "no priced way to a finished item" : best ? `${best.start.label}, ${(-best.net!).toFixed(1)} div to a finished item` : "no base with a price",
    prices: g.prices,
    decisions: g.read.map((r) => decisionOf(r, v, g.stated)),
    plan: checkPlan(v.world.ctx.target, v.world.graph, v.sol),
  };
}
