import type { CraftCatalog } from "../../../tools/craftmoves/catalog";
import { createActionCtx, WIDE_SCOPE } from "../actions";
import type { CompiledTarget } from "../compile";
import { worthCrafting } from "../graph";
import { finishedBy, type StartOption } from "../plan";
import { amountOf, assumedPrice, type MaterialPrices } from "../prices";
import { PESSIMISTIC_RULES } from "../ruleOptions";
import { makeState, SIDES, stateId } from "../state";
import type { AffixSide } from "../types";
import { expertMove, type ExpertMove } from "./expertAction";
import { matchMove, type Match } from "./matchMove";
import { replayItem, replayStates, type Reading } from "./replay";
import type { CaseDecision, CaseMod, CraftCase } from "./schema";
import { actingOn, isAlien } from "./score";
import { statedBase } from "./statedPrices";

/** What each decision of a case is, before anything is solved: nothing here scores. */

export interface Position extends Reading {
  match: Match;
}

export type GoalRead =
  | { d: CaseDecision; kind: "start" }
  /** `about`: the item as read, where it was; `solve` puts it into the plan so the engine's choice shows. */
  | { d: CaseDecision; kind: "unscorable"; why: string; about: readonly Reading[]; solve: boolean }
  | { d: CaseDecision; kind: "sale"; why: string; about: readonly Reading[]; solve: boolean }
  | { d: CaseDecision; kind: "compare"; positions: readonly Position[]; /** Only for a reveal. */ reroll: boolean | null | undefined };

export interface Reader {
  c: CraftCase;
  cat: CraftCatalog;
  /** Tiers are counted from the best there is, so items are read with every tier in the pool. */
  full: CompiledTarget;
  own: CompiledTarget;
  prices: MaterialPrices;
}

function whyMissing(m: Match): string {
  if (m.kind === "found") throw new Error("craft score: nothing is missing");
  if (m.kind === "missing" && m.id === "socket.serle") return "missing action: Serle's Triumph is only offered on full suffixes, and nobody priced it";
  return m.why;
}

function matched(r: Reader, d: CaseDecision, acting: CaseDecision, readings: readonly Reading[]): GoalRead {
  const move = expertMove(acting);
  const ctx = createActionCtx(r.own, PESSIMISTIC_RULES, WIDE_SCOPE);
  if (move.kind !== "action" && move.kind !== "reveal") throw new Error(`craft score: ${move.kind} is no move`);
  const use = move.kind === "reveal" ? ({ kind: "action", id: "reveal", omens: [] } as const) : move;
  const all = readings.map((x): Position => ({ ...x, match: matchMove({ ctx, prices: r.prices, state: x.state, mods: x.mods, decision: acting, anyWrite: true }, use) }));
  const found = all.filter((p) => p.match.kind === "found");
  if (found.length === 0) return { d, kind: "unscorable", why: whyMissing(all[0]!.match), about: readings, solve: true };
  // nobody pays for an omen without an effect if another reading gives it one
  const useful = found.filter((p) => p.match.kind === "found" && p.match.wasted === 0);
  return { d, kind: "compare", positions: useful.length > 0 ? useful : found, reroll: move.kind === "reveal" ? move.reroll : undefined };
}

export function readGoalDecision(r: Reader, d: CaseDecision): GoalRead {
  const acting = actingOn(r.c, d);
  const move: ExpertMove = expertMove(acting);
  if (move.kind === "start") return { d, kind: "start" };
  const readings = replayStates(r.cat, r.full, r.c, d);
  const read = "unscorable" in readings ? [] : readings;
  const about = read.filter((x) => !isAlien(r.own, x.state));
  const no = (why: string, solve = true): GoalRead => ({ d, kind: "unscorable", why, about, solve });
  const sale = (why: string): GoalRead => ({ d, kind: "sale", why, about, solve: false });
  if (move.kind === "other") return no(move.why);
  if (move.kind === "go-on") return no("crafts on, but the case does not say how");
  if (move.kind === "exit") return sale("the expert stops or sells");
  if ("unscorable" in readings) return no(readings.unscorable);
  if (about.length < read.length) return no(`the item carries a mod that item level ${r.own.spec.ilvl} can't roll`);
  const isDone = finishedBy({ spec: r.own.spec }, r.own);
  if (read.every((x) => isDone(x.state))) return sale("the item already is what the case set out to make");
  if (!worthCrafting(createActionCtx(r.own, PESSIMISTIC_RULES, WIDE_SCOPE), read[0]!.state)) return no("search limit: the engine does not craft on a rare without a wanted mod");
  return matched(r, d, acting, read);
}

/** What the case says is on its base. The buying decision can name a mod the start block leaves out. */
function baseMods(c: CraftCase): CaseMod[] {
  const said = c.start?.mods ?? [];
  const bought = c.decisions.find((d) => expertMove(d).kind === "start")?.state.mods ?? [];
  return [...said, ...bought.filter((m) => m.side != null && !said.some((x) => x.side === m.side))];
}

/** The case's own base at its own price; a magic base is taken to carry a dead second mod where nothing names one. */
function ownStart(r: Reader): StartOption | null {
  const price = statedBase(r.c, r.prices);
  const kind = r.c.start?.kind;
  if (price == null || !r.c.start || (kind !== "white" && kind !== "magic")) return null;
  const read = replayItem(r.cat, r.full, { rarity: kind, mods: baseMods(r.c), openPrefix: null, openSuffix: null });
  if ("unscorable" in read && kind === "magic") return null;
  const s = "unscorable" in read ? makeState({ rarity: "N" }) : read.state;
  const fill = (tokens: readonly string[], dead: string): string[] => (kind === "magic" && tokens.length === 0 ? [dead] : [...tokens]);
  return { id: "case-base", label: `the case's own base for ${price.toFixed(2)} div`, ilvl: r.own.spec.ilvl, state: makeState({ rarity: s.rarity, prefix: fill(s.prefix.tokens, DEAD.prefix), suffix: fill(s.suffix.tokens, DEAD.suffix) }), price: assumedPrice(price, "stated in the case") };
}

const DEAD: Readonly<Record<AffixSide, string>> = { prefix: "np1", suffix: "ns1" };

/** The same base at best, some of its mods dead and no cheaper: nothing to choose against. */
const isNoRival = (own: StartOption, s: StartOption): boolean =>
  s.state.rarity === own.state.rarity && amountOf(s.price)! >= amountOf(own.price)! && SIDES.every((side) => s.state[side].tokens.every((t, i) => t === DEAD[side] || t === own.state[side].tokens[i]));

/** The case's base first, then the bases on sale today that are another item and could be the better choice. */
export function basesOf(r: Reader, market: readonly StartOption[]): StartOption[] {
  const own = ownStart(r);
  const today = market.filter((s) => s.ilvl <= r.own.spec.ilvl && amountOf(s.price) != null).map((s) => ({ ...s, ilvl: r.own.spec.ilvl }));
  return own ? [own, ...today.filter((s) => stateId(s.state) !== stateId(own.state) && !isNoRival(own, s))] : today;
}
