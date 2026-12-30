import { expectedTotal, planChain, type Chain } from "./chain";
import { RARELY } from "./effort";
import { lastTouch } from "./finishing";
import { finishedBy, walkStartOf, type PlanInput, type Route } from "./plan";
import type { SalePrep } from "./prices";
import type { MaterialUse } from "./types";
import { endsWalk, sellerOf, walkStats } from "./walks";

/** What a way to start asks of the player and gives back, besides the profit per hour it is ranked by. */
export interface StartFacts {
  startId: string;
  /** Bases, currency and omens up to the first sale or finished item, what goes into it at the end included: the average, and what covers eight in ten. */
  moneyNeeded: { mean: number; eightInTen: number };
  /** Money left after one sale (sell) or one finished item (own use): eight attempts in ten lie between low and high. */
  result: { mean: number; low: number; high: number };
  /** Sell: profit per div spent. */
  perDiv: number | null;
  /** Bases used per finished item (a result good enough to use); null when the plan never makes one. */
  basesPerFinished: number | null;
  /** Sell: bases bought up to one sale, and the chance that the first sale brings less than was spent up to it; null where nothing sells. */
  toOneSale: { bases: number; lossChance: number } | null;
  /** How the bases end: given up or dropped for nothing, sold short of a finished item, or finished. Adds up to 1. */
  basesEnd: { dropped: number; soldUnfinished: number; finished: number };
  /** Handling time of one sale (sell) or one finished item (own use), bases in between included; null where there is none. */
  secondsPerItem: number | null;
  /** Used on average over the stretch `moneyNeeded` covers. */
  materials: readonly UsedMaterial[];
  /** Chance that an owned item is given up before it is finished; null for bases that can be bought again. */
  ownGivenUp: number | null;
}

export interface UsedMaterial {
  id: string;
  label: string;
  used: number;
}

/** Per base. Less than this only comes from chances the solver rounded: nobody ever sees it. */
const NEVER_USED = 1e-6;

/** Walks per start: enough for a budget, few enough to do for every start. */
const WALKS = 10_000;

/**
 * What one base uses up on average, rerolls paid for at a reveal and what goes into an item at the end
 * included. Worked out and not counted from walks: rare dear steps would make both this and the mean jump about.
 */
function materialsUsed({ world: { graph }, solution, state }: Route, chain: Chain, prepOf: (s: number) => SalePrep | null): UsedMaterial[] {
  const [labels, perState] = [new Map<string, string>(), new Map<number, Map<string, number>>()];
  const add = (s: number, materials: readonly MaterialUse[], times: number): void => {
    const own = perState.get(s) ?? new Map<string, number>();
    perState.set(s, own);
    for (const m of materials) {
      labels.set(m.id, m.label);
      own.set(m.id, (own.get(m.id) ?? 0) + times * m.qty);
    }
  };
  for (const s of chain.groups.order) {
    const step = chain.steps[s];
    if (!step) {
      add(s, prepOf(s)?.materials ?? [], 1);
      continue;
    }
    const { action } = graph.edges[s]![solution.policy[s]!]!;
    add(s, action.materials, 1);
    if (step.rerolls > 0) add(s, action.reroll ?? [], step.rerolls);
  }
  const at = (id: string) => (s: number): number => perState.get(s)?.get(id) ?? 0;
  return [...labels].map(([id, label]) => ({ id, label, used: expectedTotal(chain, at(id), (_, s) => at(id)(s))[state]! })).filter((m) => m.used > NEVER_USED).sort((a, b) => b.used - a.used);
}

/** How a base of this start ends. Exits that pay nothing, a new base and buying it finished, all drop it. */
function endsOf({ solution, state }: Route, chain: Chain, finished: (s: number) => boolean): StartFacts["basesEnd"] {
  const share = (of: (s: number, kind: string) => boolean): number => expectedTotal(chain, (s) => (of(s, solution.exits[s]!.kind) ? 1 : 0), "none")[state]!;
  const [done, unfinished] = [share((s, kind) => kind === "use" || (kind === "sell" && finished(s))), share((s, kind) => kind === "sell" && !finished(s))];
  return { finished: done, soldUnfinished: unfinished, dropped: Math.max(0, 1 - done - unfinished) };
}

export function startFacts(input: PlanInput, r: Route): StartFacts {
  const { world: { graph, ctx }, solution, state, earnings } = r;
  if (r.price == null) throw new Error(`craft engine: ${r.start.id} has no price, so no budget`);
  const chain = planChain(graph, solution, [state]);
  const isFinished = finishedBy(input, ctx.target);
  const finished = (s: number): boolean => isFinished(graph.states[s]!);
  const basesEnd = endsOf(r, chain, finished);
  const share = basesEnd.finished;
  const valueOf = input.valuer(ctx.target);
  const prepOf = (s: number): SalePrep | null => lastTouch(graph, solution, valueOf, input.runes, s);
  const spend = r.price + expectedTotal(chain, (s) => prepOf(s)?.cost ?? 0, "costs")[state]!;
  const oneOff = r.start.owned === true;
  const start = walkStartOf(r);
  const again = earnings != null && start.again;
  const walks = walkStats(chain, solution, start, { isFull: finished, sell: sellerOf(valueOf, graph.states), keep: (s) => prepOf(s)?.cost ?? 0 }, WALKS, 1);
  // exact where the chain gives it; the walks only add the spread
  const mean = earnings == null ? -r.spent!.money : again ? earnings.perBase / earnings.sold : earnings.perBase;
  // bases started over until one ends the attempt, as in walkPlan
  const attempts = oneOff ? 1 : 1 / expectedTotal(chain, (s) => (endsWalk(solution.exits[s]!.kind, start.again) ? 1 : 0), "none")[state]!;
  const sells = earnings != null && earnings.sold > RARELY;
  return {
    startId: r.start.id,
    toOneSale: again ? { bases: 1 / earnings.sold, lossChance: walks.lossShare } : null,
    moneyNeeded: { mean: spend * attempts, eightInTen: walks.budget80 },
    result: { mean, low: walks.net.low, high: walks.net.high },
    perDiv: earnings == null ? null : spend > 0 ? earnings.perBase / spend : 0,
    basesPerFinished: earnings == null ? (oneOff || !solution.feasible ? null : attempts) : share > RARELY ? 1 / share : null,
    basesEnd,
    secondsPerItem: earnings == null ? (solution.feasible ? r.spent!.seconds : null) : sells ? earnings.seconds / earnings.sold : null,
    materials: materialsUsed(r, chain, prepOf).map((m) => ({ ...m, used: m.used * attempts })),
    ownGivenUp: earnings == null && oneOff ? basesEnd.dropped : null,
  };
}

/** The start that leaves the most per base, when it is not the one that earns the most per hour. */
export function bestPerBase(routes: readonly Route[], best: Route | null): Route | null {
  const top = routes.filter((r) => r.net != null && !r.start.owned).reduce<Route | null>((a, b) => (a == null || b.net! > a.net! ? b : a), null);
  return top && top !== best && best && !best.start.owned && top.net! > best.net! ? top : null;
}
