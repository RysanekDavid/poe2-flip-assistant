import type { CraftCatalog } from "../../../tools/craftmoves/catalog";
import { createActionCtx, WIDE_SCOPE } from "../actions";
import type { CompiledTarget } from "../compile";
import { solveAtRate } from "../effort";
import { worthCrafting } from "../graph";
import { buildWorld, choicesAt, goalOf, type Alternative, type PlanInput, type StartOption, type World } from "../plan";
import { costOf, type Valuer } from "../prices";
import { describeItem } from "../report";
import { exitFacts, type RestartSolution } from "../restart";
import { PESSIMISTIC_RULES } from "../ruleOptions";
import { bitsOf } from "../solve";
import { allSlots, slotInfo, stateId } from "../state";
import type { EngineAction, EngineState } from "../types";
import { expertMove, type ExpertMove } from "./expertAction";
import { checkPlan, illegalChoice, type PlanCheck } from "./legality";
import { matchMove, unpricedWanted, type Match } from "./matchMove";
import { replayStates, type Reading } from "./replay";
import { judgeReroll, rerollAt } from "./reveal";
import { isTie, PRICE_UNCERTAINTY } from "./rules";
import { row, together, type Choice, type Compared, type Row, type Stage, type Verdict } from "./row";
import type { CaseDecision, CraftCase } from "./schema";

/**
 * Compares the engine's choice with the expert's by what items sell for: for stopping, selling and work
 * beyond the stated goal. The expert's step may be anything the rules allow; what follows it is the
 * engine's own best play. Both are judged by the engine's own odds and sale prices, so a gap says how
 * the two differ, not who is right.
 */

export const nextOf = (a: EngineAction): readonly EngineState[] => (a.result.kind === "rolled" ? a.result.outcomes.map((o) => o.state) : a.result.options);
export const stageOf = (s: EngineState): Stage => (s.rarity === "N" ? "white" : s.rarity === "M" ? "magic" : "rare");

/** One use of any legal action, then the engine's best play. Null when a material has no price. */
export function actionWorth(world: World, sol: RestartSolution, input: Pick<ScoreInput, "prices">, a: EngineAction): number | null {
  const cost = costOf(input.prices, a.materials);
  if (cost.unknown.length > 0) return null;
  const at = (s: EngineState): number => sol.value[world.graph.index.get(stateId(s))!]!;
  const r = a.result;
  if (r.kind === "rolled") return r.outcomes.reduce((n, o) => n + o.p * at(o.state), 0) - cost.known;
  const values = r.options.map(at);
  const best = (mask: number): number => Math.max(...bitsOf(mask).map((b) => values[b]!));
  const again = costOf(input.prices, r.reroll ?? []);
  const second = r.reroll == null || again.unknown.length > 0 ? -Infinity : r.sets.reduce((n, x) => n + x.p * best(x.mask), 0) - again.known;
  return r.sets.reduce((n, x) => n + x.p * Math.max(second, best(x.mask)), 0) - cost.known;
}

/** Everything but the starts, the goal and what items sell for. */
export type ScoreInput = Omit<PlanInput, "starts" | "goal" | "valuer" | "known" | "rate">;

/** A case with what its item sells for: at the measured prices, and at the ends of their ranges. */
export interface PricedCase {
  case: CraftCase;
  valuer: PlanInput["valuer"];
  ends: ReadonlyArray<PlanInput["valuer"]>;
}

/** One reading of the item in a decision, with the expert's step found on it. */
interface Position extends Reading {
  decision: CaseDecision;
  move: ExpertMove;
  /** Null: the expert sells, or stops here. */
  match: Match | null;
}

type Read = { d: CaseDecision; positions: readonly Position[] } | { d: CaseDecision; why: string; about: readonly Reading[] };

export interface SaleReading {
  reader: World;
  own: World;
  read: readonly Read[];
}

const FREE = { status: "assumed", value: 0, low: 0, high: 0, reason: "scoring compares choices, not starts" } as const;

const itemOf = ({ state: s }: CaseDecision): string => JSON.stringify([s.rarity?.toLowerCase(), s.openPrefix, s.openSuffix, s.mods.map((m) => [m.text, m.side, m.tier, m.kind])]);

/**
 * The decision that says what the expert does with this item. A price check, a rune or a Divine Orb is
 * no way out when the case then uses a currency on the very same item: that use is the choice.
 */
export function actingOn(c: CraftCase, d: CaseDecision): CaseDecision {
  const move = expertMove(d);
  if (move.kind !== "go-on" && move.kind !== "exit") return d;
  const same = move.kind === "exit" || move.sameItem;
  if (same && d.state.mods.length === 0) return d;
  return c.decisions.find((x) => x.n > d.n && ["action", "reveal"].includes(expertMove(x).kind) && (!same || itemOf(x) === itemOf(d))) ?? d;
}

/** Does the item carry a mod its item level can't have? Then the case and the pool don't fit together. */
export const isAlien = (target: CompiledTarget, s: EngineState): boolean => {
  const canExist = new Set(target.families.flatMap((f) => f.tiers.map((t) => t.classId)));
  return allSlots(s).some((t) => {
    const slot = slotInfo(t);
    return slot.kind === "mod" && !slot.crafted && !canExist.has(slot.classId);
  });
};

/** Why the two can't be compared before any price is looked at; null when they can. */
function whyNot(world: World, p: Position): string | null {
  if (p.match?.kind === "unclear") return p.match.why;
  if (p.match?.kind === "missing" && p.match.id === "socket.serle") return "Serle's Triumph is only offered on full suffixes, and nobody priced it";
  if (p.match?.kind === "missing") return p.match.why;
  const open = unpricedWanted({ ctx: world.ctx, mods: p.mods });
  if (open.length > 0) return `the expert wants a mod nobody has priced: ${open.map((x) => x.replaceAll("\n", " / ")).join("; ")}`;
  return worthCrafting(world.ctx, p.state) ? null : "search limit: the engine does not craft on a rare without the key mod";
}

function readDecision(cat: CraftCatalog, w: Pick<SaleReading, "reader" | "own">, input: ScoreInput, c: CraftCase, d: CaseDecision): Read {
  const acting = actingOn(c, d);
  const move = expertMove(acting);
  const readings = replayStates(cat, w.reader.ctx.target, c, d);
  const all = "unscorable" in readings ? [] : readings.filter((r) => !isAlien(w.own.ctx.target, r.state));
  const no = (why: string): Read => ({ d, why, about: all });
  if (move.kind === "start") return no("buys a base; the plan's list of starts answers that");
  if (move.kind === "other") return no(move.why);
  if (move.kind === "go-on") return no("crafts on, but the case does not say how");
  if ("unscorable" in readings) return no(readings.unscorable);
  if (all.length < readings.length) return no(`the item carries a mod that item level ${w.own.ilvl} can't roll`);
  const ctx = createActionCtx(w.own.ctx.target, input.rules ?? PESSIMISTIC_RULES, WIDE_SCOPE);
  const use = move.kind === "reveal" ? ({ kind: "action", id: "reveal", omens: [] } as const) : move.kind === "action" ? move : null;
  const found = all.map((r): Position => ({ ...r, decision: d, move, match: use ? matchMove({ ctx, prices: input.prices, state: r.state, mods: r.mods, decision: acting }, use) : null }));
  // the expert's step was possible, and nobody pays for an omen without an effect if another reading gives it one
  const possible = found.filter((p) => whyNot(w.own, p) == null);
  const useful = possible.filter((p) => p.match?.kind !== "found" || p.match.wasted === 0);
  return possible.length > 0 ? { d, positions: useful.length > 0 ? useful : possible } : no(whyNot(w.own, found[0]!)!);
}

/** Reading only: what the case says, with no plan solved and nothing scored. */
export function readSale(cat: CraftCatalog, input: ScoreInput, c: CraftCase, only?: ReadonlySet<number>): SaleReading {
  // tiers are counted from the best one there is, so items are read with every tier in the pool
  const reader = buildWorld({ ...input, starts: [] });
  const own = buildWorld({ ...input, starts: [] }, {}, c.ilvl ?? input.spec.ilvl);
  const read = c.decisions.filter((d) => only?.has(d.n) ?? true).map((d) => readDecision(cat, { reader, own }, input, c, d));
  return { reader, own, read };
}

/** Values no lower than the real ones: what an unpriced item can bring at most, where the prices say so. */
const atMost = (valuer: PlanInput["valuer"]): PlanInput["valuer"] => (t: CompiledTarget) => {
  const known = valuer(t);
  return (s) => {
    const v = known(s);
    return v.atMost == null ? v : { value: v.atMost, unknown: [] };
  };
};

/** The items to plan from: those of the case, and whatever the expert's own step can lead to. */
function startsOf(ilvl: number, read: readonly Read[]): StartOption[] {
  const states = read.flatMap((r) => ("positions" in r ? r.positions.flatMap((p) => [p.state, ...(p.match?.kind === "found" ? nextOf(p.match.action) : [])]) : r.about.map((x) => x.state)));
  return [...new Map(states.map((s) => [stateId(s), s])).values()].map((state, i) => ({ id: `item-${i}`, label: `item ${i}`, ilvl, state, price: FREE }));
}

/** One solved view of the case: a plan and the sale values it was made with. */
interface View {
  sol: RestartSolution;
  sale: Valuer;
}

interface Views {
  main: View;
  filled: View;
  ends: readonly View[];
}

/** Solves the case's items for each set of sale values, each plan starting from the one before. */
function viewsOf(world: World, input: ScoreInput, starts: readonly StartOption[], priced: PricedCase): Views {
  let warm: Int32Array | undefined;
  const view = (valuer: PlanInput["valuer"]): View => {
    const plan: PlanInput = { ...input, valuer, starts, goal: "sell" };
    const sol = solveAtRate(world.graph, exitFacts(world.graph, goalOf(plan, world)), 0, warm);
    warm = sol.policy;
    return { sol, sale: valuer(world.ctx.target) };
  };
  return { main: view(priced.valuer), filled: view(atMost(priced.valuer)), ends: priced.ends.map(view) };
}

interface Valued {
  engine: Alternative;
  id: string;
  value: number;
  /** Price of the materials of both first moves: what a wrong exchange price can shift. */
  materials: number;
}

function compare(world: World, { sol, sale }: View, input: ScoreInput, p: Position): Valued | string {
  const state = world.graph.index.get(stateId(p.state))!;
  const engine = choicesAt(world.graph, sol, state)[0]!;
  const mine = world.graph.edges[state]!.find((e) => e.action.id === engine.id)?.cost ?? 0;
  if (p.match?.kind === "found") {
    const { action, wasted } = p.match;
    const value = actionWorth(world, sol, input, action);
    if (value == null) return "a material of the expert's action has no price";
    return { engine, id: action.id, value: value - wasted, materials: mine + wasted + costOf(input.prices, action.materials).known };
  }
  return sale(p.state).value == null ? "nobody knows what the item sells for as it is" : { engine, id: "sell", value: sol.exits[state]!.value, materials: mine };
}

/** The first difference between the two choices that the inputs explain. */
function causeOf(p: Position, { engine, id }: Valued): string {
  if (engine.id === "sell") return "the engine sells now";
  if (id === "sell") return "the engine crafts on, the expert stops";
  if (engine.id.split(/[.+]/)[0] === id.split(/[.+]/)[0]) return "same currency, another grade, omen or slot";
  if (p.assumed.some((a) => !/^\d+ unnamed/.test(a))) return "another currency, on an item the case leaves partly open";
  return "another currency";
}

interface Judged {
  verdict: Verdict;
  compared: Compared | null;
  engine: Choice | null;
  expertId: string | null;
  notes: readonly string[];
}

/** Can the item still turn into anything somebody priced? If not, stopping would look right for no reason. */
function sellsAhead(world: World, { sale }: View, from: number): boolean {
  const seen = new Set([from]);
  // a Set grows while it is walked: every state is visited once
  for (const i of seen) {
    if ((sale(world.graph.states[i]!).value ?? 0) > 0) return true;
    for (const e of world.graph.edges[i]!) for (const next of e.next) seen.add(next);
  }
  return false;
}

function judge(world: World, views: Views, input: ScoreInput, p: Position): Judged {
  const main = compare(world, views.main, input, p);
  const state = world.graph.index.get(stateId(p.state))!;
  const best = choicesAt(world.graph, views.main.sol, state)[0]!;
  const unscorable = (why: string): Judged => ({ verdict: { kind: "unscorable", why }, compared: null, engine: best, expertId: p.match?.kind === "found" ? p.match.action.id : null, notes: [] });
  if (typeof main === "string") return unscorable(main);
  if (!sellsAhead(world, views.main, state)) return unscorable("nobody priced anything this item can become");
  const tie = (v: Valued): boolean => isTie(v.engine.value, v.value);
  const filled = compare(world, views.filled, input, p);
  if (typeof filled === "string" || tie(filled) !== tie(main)) return unscorable("it depends on items below the lowest price step, which nobody priced");
  const reroll = p.move.kind === "reveal" && best.id === "reveal" ? rerollAt(world.graph, views.main.sol, state) : null;
  if (reroll && p.move.kind === "reveal") return judgeReroll(reroll, p.move.reroll, (v) => v);
  const compared: Compared = { engine: main.engine.value, expert: main.value, gap: main.engine.value - main.value };
  const made = (verdict: Verdict, notes: readonly string[] = []): Judged => ({ verdict, compared, engine: main.engine, expertId: main.id, notes });
  if (main.id === main.engine.id) return made({ kind: "agree", how: "same action" });
  if (tie(main)) return made({ kind: "agree", how: "tie" });
  const open = views.ends.some((v) => {
    const c = compare(world, v, input, p);
    return typeof c !== "string" && tie(c);
  });
  const close = Math.abs(compared.gap) <= PRICE_UNCERTAINTY * main.materials;
  return made({ kind: "differ", why: causeOf(p, main) }, [...(open ? ["a tie at one end of the asking prices"] : []), ...(close ? [`a ${PRICE_UNCERTAINTY * 100}% error in the two moves' material prices could close the gap`] : [])]);
}

const blankOf = (d: CaseDecision): Pick<Row, "n" | "by" | "expert"> => ({ n: d.n, by: "sale", expert: { text: d.action.do, id: null, reason: d.reason } });
const illegalOf = (world: World, s: EngineState | undefined, engine: Choice | null): string | null => (s && engine ? illegalChoice(world.ctx.target, s, engine.id) : null);

function rowOf(world: World, views: Views, input: ScoreInput, r: Read): Row {
  const blank = blankOf(r.d);
  if ("why" in r) {
    const state = r.about[0]?.state;
    const at = state ? world.graph.index.get(stateId(state)) : undefined;
    const engine = at == null ? null : choicesAt(world.graph, views.main.sol, at)[0]!;
    return row({ ...blank, verdict: { kind: "unscorable", why: r.why }, engine, illegal: illegalOf(world, state, engine), item: state ? describeItem(world.ctx.target, state) : null, stage: state ? stageOf(state) : null, assumed: r.about[0]?.assumed ?? [] });
  }
  const judged = r.positions.map((p) => judge(world, views, input, p));
  const { verdict, compared, from: all, at } = together(judged);
  const p = r.positions[at]!;
  const illegal = judged.map((j, i) => illegalOf(world, r.positions[i]!.state, j.engine)).find((x) => x != null) ?? null;
  return row({ ...blank, verdict, compared, engine: all.engine, notes: all.notes, illegal, expert: { ...blank.expert, id: all.expertId }, item: describeItem(world.ctx.target, p.state), stage: stageOf(p.state), assumed: p.assumed });
}

export interface SaleScore {
  rows: readonly Row[];
  plan: PlanCheck;
}

/** `only`: the decisions to score; all of them by default. */
export function scoreCase(cat: CraftCatalog, input: ScoreInput, priced: PricedCase, only?: ReadonlySet<number>): SaleScore {
  const { case: c } = priced;
  const { own, read } = readSale(cat, input, c, only);
  const starts = startsOf(own.ilvl, read);
  const world = buildWorld({ ...input, starts }, {}, own.ilvl);
  const views = viewsOf(world, input, starts, priced);
  return { rows: read.map((r) => rowOf(world, views, input, r)), plan: checkPlan(world.ctx.target, world.graph, views.main.sol) };
}
