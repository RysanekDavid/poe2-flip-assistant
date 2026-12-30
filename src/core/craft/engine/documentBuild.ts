import type { CraftCatalog } from "../../tools/craftmoves/catalog";
import type { CraftCost, MeasuredAsk } from "./buyCompare";
import { rateOf } from "./effort";
import { itemWriter } from "./documentItems";
import type { LayoutLimits } from "./documentLayout";
import { rounded } from "./documentSale";
import { chainOf, documentPlan } from "./documentSteps";
import { HANDLING, PER_HOUR } from "./handling";
import { forPlayers, plainText, textOf, type Note } from "./remarks";
import { finishedBy, scoreOf, type PlanInput, type Route } from "./plan";
import { PLAN_DOCUMENT_VERSION, PlanDocumentSchema, type DocItem, type DocPrice, type DocStep, type PlanDocument } from "./planDocument";
import { amountOf, type EngineQuote } from "./prices";
import { buyingText, verdictText } from "./report";
import type { StartFacts } from "./startFacts";
import { lastsAnHour, supplyFacts } from "./supply";
import { SOME, type CraftPlan } from "./verdict";
import type { TurningPrice } from "./turningPrices";
import type { ClassWeights } from "./weights";

/** Puts solved plans into a plan document. Nothing is worked out here that the plan does not hold. */

/** One base type with its plan: bases that share a document share the target and the item pool. */
export interface PlannedBase {
  base: string;
  input: PlanInput;
  plan: CraftPlan;
}

export interface NamedQuote {
  id: string;
  label: string;
  quote: EngineQuote;
}

export interface DocumentInput {
  id: string;
  title: string;
  league: string;
  /** Epoch ms the document is made at; price ages are counted from it. */
  now: number;
  cat: CraftCatalog;
  weights: ClassWeights;
  bases: readonly PlannedBase[];
  saleShares: PlanDocument["saleShares"];
  sales: readonly NamedQuote[];
  /** Materials used outside the steps, such as the runes put in before a sale. */
  otherMaterials: ReadonlyArray<{ id: string; label: string }>;
  assumptions: readonly Note[];
  leftOut: readonly Note[];
  notes: readonly Note[];
  /** Goal: the share of the ask that misses are taken to sell for where the document says what they could bring. */
  missShare?: number;
  /** Worked out by the caller, because every one takes many solves. */
  turningPrices?: readonly TurningPrice[];
  limits?: LayoutLimits;
}

const HOUR = 3_600_000;

export function documentPrice(q: EngineQuote, now: number): DocPrice {
  const none = { kind: null, source: null, capturedAt: null, ageHours: null };
  if (q.status === "unknown") return { status: "unknown", value: null, low: null, high: null, ...none, reason: q.reason };
  const amounts = { value: q.value, low: q.low, high: q.high, reason: q.reason };
  if (q.status === "assumed") return { status: "assumed", ...amounts, ...none };
  const listings = q.kind === "ask" ? { sellers: q.sellers, matched: q.matched } : {};
  return { status: "priced", ...amounts, ...listings, kind: q.kind, source: q.source, capturedAt: new Date(q.capturedAt).toISOString(), ageHours: Math.round(Math.max(0, now - q.capturedAt) / HOUR) };
}

const perHourOf = (r: Route): number | null => (r.earnings && !r.start.owned && r.net! > 0 && lastsAnHour(r) !== false ? rounded(rateOf(r.earnings) * PER_HOUR) : null);

function supplyRow(r: Route): Pick<DocStart, "supply"> {
  const f = supplyFacts(r);
  return f ? { supply: { ...f, total: rounded(f.total), sales: rounded(f.sales), hours: rounded(f.hours) } } : {};
}

/** Notes on the one wanted mod of a bought base what the search for it asked for. */
function boughtItem(item: DocItem, boughtMinimum: number | undefined): DocItem {
  const key = boughtMinimum == null ? -1 : item.mods.findIndex((m) => m.kind === "mod" && m.wanted);
  return key < 0 ? item : { ...item, mods: item.mods.map((m, i) => (i === key && m.kind === "mod" ? { ...m, boughtMinimum } : m)) };
}

type DocStart = PlanDocument["starts"][number];

/** Everything about a start that only its simulated walks and its solved plan tell. */
function factsOf(d: DocumentInput, { input }: PlannedBase, r: Route, f: StartFacts): Partial<DocStart> {
  const { basesEnd: e, ownGivenUp } = f;
  const misses = r.spent?.misses;
  return {
    basesEnd: { dropped: rounded(e.dropped), soldUnfinished: rounded(e.soldUnfinished), finished: rounded(e.finished) },
    ...(f.secondsPerItem == null ? {} : { secondsPerItem: rounded(f.secondsPerItem) }),
    materials: f.materials.map(({ id, label, used }) => {
      const quote = input.prices.quote(id);
      const price = amountOf(quote);
      return { id, label, used: rounded(used), cost: price == null ? null : rounded(used * price), assumed: quote.status === "assumed" };
    }),
    ...(misses && d.missShare != null ? { misses: { saleShare: d.missShare, bring: rounded(misses.money), seconds: rounded(misses.seconds), leaves: rounded(r.spent!.money - misses.money) } } : {}),
    ...(r.spent && r.spent.extras > 0 ? { extras: rounded(r.spent.extras) } : {}),
    ...(ownGivenUp == null || !r.spent ? {} : { ownItem: { givenUp: rounded(ownGivenUp), untilFinished: rounded(r.spent.money - r.price!) } }),
    ...(f.toOneSale ? { basesPerSale: rounded(f.toOneSale.bases), noProfitChance: rounded(f.toOneSale.lossChance) } : {}),
  };
}

function startOf(d: DocumentInput, b: PlannedBase, r: Route, chosen: boolean): DocStart {
  const { base, input, plan } = b;
  const facts = plan.facts.find((f) => f.startId === r.start.id);
  const writer = itemWriter(d.cat, r.world.ctx.target);
  const range = facts && { mean: rounded(facts.result.mean), low: rounded(facts.result.low), high: rounded(facts.result.high) };
  return {
    id: r.start.id, label: r.start.label, base, ilvl: r.start.ilvl, item: boughtItem(writer.item(r.start.state), r.start.boughtMinimum), owned: r.start.owned === true, chosen,
    price: documentPrice(r.start.price, d.now),
    net: r.net == null ? null : rounded(r.spent ? -r.spent.money : r.net),
    perHour: perHourOf(r),
    ...supplyRow(r),
    worthPaying: rounded(input.goal === "sell" ? r.value : Math.max(0, r.value - r.solution.restart)),
    result: range ?? null,
    moneyNeeded: facts ? { mean: rounded(facts.moneyNeeded.mean), eightInTen: rounded(facts.moneyNeeded.eightInTen) } : null,
    basesPerFinished: facts?.basesPerFinished == null ? null : rounded(facts.basesPerFinished),
    ...(facts ? factsOf(d, b, r, facts) : {}),
    first: { id: r.first.id, label: r.first.label },
  };
}

function goalOf(d: DocumentInput, { input, plan }: PlannedBase): PlanDocument["goal"] {
  const [world] = [...plan.worlds.values()];
  const writer = itemWriter(d.cat, world!.ctx.target);
  const labelOf = (id: string): string => input.spec.classes.find((c) => c.id === id)!.label;
  return {
    label: input.spec.label,
    wanted: input.spec.classes.map((c) => ({ label: c.label, side: c.side, options: writer.tiersOf(c.id) })),
    results: input.spec.results.map((r) => ({ label: r.label, finished: r.full || r.acceptable, needs: r.needs.map((n) => ({ count: n.count, anyOf: n.anyOf.map(labelOf) })) })),
  };
}

function verdictOf({ input, plan }: PlannedBase): PlanDocument["verdict"] {
  const v = plan.verdict;
  return {
    kind: v.kind, text: verdictText(v, input.goal, plan.buying),
    missing: v.kind === "unknown" ? [...v.missing] : [],
    unchecked: v.kind === "buy" || v.kind === "skip" ? [...v.unchecked] : [],
    breakEven: v.kind === "unknown" ? v.breakEven : null,
  };
}

/** What buying the finished item instead costs, as the plan's verdict was held against it. */
function buyingOf(d: DocumentInput, { plan: { buying } }: PlannedBase): Pick<PlanDocument, "buying"> {
  if (!buying) return {};
  const { decision, dps, plain, notInDps, missing, time } = buying;
  const costs = (c: CraftCost): Pick<NonNullable<PlanDocument["buying"]>, "craftCost" | "craftSeconds" | "craftWithTime" | "worthPaying"> =>
    ({ craftCost: rounded(c.cost), craftSeconds: rounded(c.seconds), craftWithTime: rounded(c.withTime), worthPaying: rounded(c.worthPaying) });
  const dpsRange = (r: typeof dps): { typical: number; low: number; high: number } => ({ typical: rounded(r.typical), low: rounded(r.low), high: rounded(r.high) });
  type Ask = NonNullable<NonNullable<PlanDocument["buying"]>["same"]>;
  const ask = (a: MeasuredAsk | null): Ask | null => a && {
    value: rounded(a.value), low: rounded(a.low), high: rounded(a.high), from: a.from.map(({ id, label, at, quote }) => ({ id, label, minDps: at, ...documentPrice(quote, d.now) })),
  };
  const { stronger } = buying;
  return {
    buying: {
      decision, text: buyingText(buying), finishedDps: dpsRange(dps), notInDps: [...notInDps], ...costs(buying), buySeconds: time.buying,
      ...(plain ? { plain: { ...costs(plain), finishedDps: dpsRange(plain.dps) } } : {}), missing: [...missing],
      same: ask(buying.same), floor: ask(buying.floor), stronger: stronger && { ...ask({ ...stronger, from: [stronger.search] })!, beats: rounded(stronger.beats), notAsked: [...stronger.unasked] },
    },
  };
}

/** Every material a listed step, a reroll or a way to start uses. */
function materialsOf(d: DocumentInput, best: PlannedBase, steps: readonly DocStep[], starts: readonly DocStart[]): PlanDocument["prices"]["materials"] {
  const used = [...steps.flatMap((s) => [...(s.action?.materials ?? []), ...(s.action?.reroll?.materials ?? [])]), ...starts.flatMap((s) => s.materials ?? []), ...d.otherMaterials];
  return [...new Map(used.map((m) => [m.id, m.label]))].map(([id, label]) => ({ id, label, ...documentPrice(best.input.prices.quote(id), d.now) }));
}

/** What one Divine Orb buys, as the plan's own prices say; null where one of them has none. */
function ratesOf({ input: { prices } }: PlannedBase): NonNullable<PlanDocument["prices"]["perDivine"]> {
  const per = (id: string): number | null => {
    const amount = amountOf(prices.quote(id));
    return amount ? rounded(1 / amount) : null;
  };
  const read = [prices.quote("exalted"), prices.quote("chaos")].flatMap((q) => (q.status === "priced" ? [q.capturedAt] : []));
  return { exalted: per("exalted"), chaos: per("chaos"), capturedAt: read.length > 0 ? new Date(Math.min(...read)).toISOString() : null };
}

function turnsOf({ input: { prices } }: PlannedBase, list: readonly TurningPrice[], labelOf: (id: string) => string): NonNullable<PlanDocument["turningPrices"]> {
  return list.map(({ id, value, from, to, turns }) => {
    const [low, high] = [amountOf(prices.quote(id), "low") ?? value, amountOf(prices.quote(id), "high") ?? value];
    return {
      id, label: labelOf(id), assumed: rounded(value), from: rounded(from), to: rounded(to),
      turns: turns.map((t) => ({ ...t, price: rounded(t.price), changes: [...t.changes], inRange: low <= t.price && t.price <= high })),
    };
  });
}

const remarksOf = (about: NonNullable<PlanDocument["remarks"]>[number]["about"], notes: readonly Note[]): NonNullable<PlanDocument["remarks"]> =>
  notes.map((n) => {
    const plain = typeof n === "string" ? null : plainText(n);
    return plain == null ? { about, audience: "developer", text: textOf(n) } : { about, audience: "player", text: plain };
  });

/** Every chance in the document counts on this, so the player has to know it, most of all where it makes no difference to the worth. */
const orderNote = (steps: readonly DocStep[]): Note[] =>
  steps.some((s) => (s.choose?.length ?? 0) > 1) ? [forPlayers("At the Well of Souls take the offered mod that is highest on the step's list. Of equals, take the highest on this list too: the chances and the next steps count on that order.")] : [];

/** Results left out of the lines of their step less often than this, per finished item, go without a remark. */
const WORTH_SAYING = 0.001;

/** What the steps leave out, per finished item: the chance per base says little where one item takes dozens. */
export function strayNote(plan: Pick<NonNullable<PlanDocument["plan"]>, "strayPerItem" | "unlistedPerItem"> | null, mode: PlanDocument["mode"]): Note[] {
  const [share, unlisted] = [plan?.strayPerItem ?? 0, plan?.unlistedPerItem ?? 0];
  const item = mode === "sell" ? "sale" : "finished item";
  const shareText = (n: number): string => (n < 0.01 ? "less than 1%" : `about ${Math.round(100 * n)}%`);
  return [
    ...(share === 0 ? [] : [forPlayers(`The steps don't cover every item. Up to one ${item}, bases you give up included, the chance to meet one without a step is ${shareText(share)}.`)]),
    // a rare result is left out of the step's own lines, not of the document
    ...(unlisted < WORTH_SAYING ? [] : [forPlayers(`An item that your step doesn't list may still have a step: look for it by the mods on it. That happens about ${unlisted < 0.95 ? `once in ${Math.round(1 / unlisted)} ${item}s` : `${unlisted.toFixed(1)} times per ${item}`}.`)]),
  ];
}

/** Shares of the ask every sell document is worked out for. */
export const SALE_SHARES = [1, 0.8, 0.6, 0.4] as const;

export const shareRow = (r: Route): Pick<PlanDocument["saleShares"][number], "startId" | "startLabel" | "net" | "perHour" | "pays" | "first"> => ({
  startId: r.start.id, startLabel: r.start.label, net: rounded(r.net!), perHour: perHourOf(r), pays: r.net! > SOME, first: r.first.label,
});

/** The plan worth following: the best start over all bases. */
export const bestBase = (bases: readonly PlannedBase[]): PlannedBase => {
  const score = ({ plan }: PlannedBase): number => (plan.best ? scoreOf(plan.best) : -Infinity);
  return bases.reduce((a, b) => (score(b) > score(a) ? b : a));
};

export function buildPlanDocument(d: DocumentInput): PlanDocument {
  const top = bestBase(d.bases);
  const { input, plan } = top;
  const { best, stats } = plan;
  const valueOf = best && input.valuer(best.world.ctx.target);
  const steps = best && stats && valueOf ? documentPlan({
    route: best, stats, chain: chainOf(best), writer: itemWriter(d.cat, best.world.ctx.target), valueOf, prices: input.prices, finished: finishedBy(input, best.world.ctx.target), ...(input.runes ? { runes: input.runes } : {}), ...(d.limits ? { limits: d.limits } : {}),
  }) : null;
  const all = d.bases.flatMap((b) => b.plan.routes.map((r) => ({ b, r }))).sort((x, y) => scoreOf(y.r) - scoreOf(x.r));
  const starts = all.map(({ b, r }) => startOf(d, b, r, r === best));
  const unpriced = [...new Set([...plan.worlds.values()].flatMap((w) => w.graph.unpricedNames))];
  const leftOut: Note[] = [...d.leftOut, ...(unpriced.length > 0 ? [{ text: `No price, so never used: ${plan.unpriced.join(", ")}.`, plain: `Nobody has a price for ${unpriced.join(" and ")}, so the plan never uses them.` }] : [])];
  const materials = materialsOf(d, top, steps?.steps ?? [], starts);
  const target = [...plan.worlds.values()][0]!.ctx.target;
  const notes = [...d.notes, ...orderNote(steps?.steps ?? []), ...strayNote(steps, input.goal === "sell" ? "sell" : "goal")];
  const doc: PlanDocument = {
    schemaVersion: PLAN_DOCUMENT_VERSION, id: d.id, title: d.title, league: d.league, createdAt: new Date(d.now).toISOString(),
    mode: input.goal === "sell" ? "sell" : "goal",
    itemClass: input.spec.itemClass,
    goal: goalOf(d, top),
    verdict: verdictOf(top),
    ...buyingOf(d, top),
    starts,
    plan: steps,
    saleShares: d.saleShares,
    closeCalls: plan.closeCalls && plan.closeCalls.map((c) => ({ ...c, changes: [...c.changes] })),
    ...(d.turningPrices ? { turningPrices: turnsOf(top, d.turningPrices, (id) => materials.find((m) => m.id === id)?.label ?? id) } : {}),
    prices: { materials, perDivine: ratesOf(top), sales: d.sales.map(({ id, label, quote }) => ({ id, label, ...documentPrice(quote, d.now) })) },
    odds: { source: d.weights.source, patch: d.weights.patch, inferredTiers: target.inferredMods.length },
    handling: { ...(input.times ?? HANDLING) },
    assumptions: d.assumptions.map(textOf),
    leftOut: leftOut.map(textOf),
    notes: notes.map(textOf),
    remarks: [...remarksOf("assumption", d.assumptions), ...remarksOf("left-out", leftOut), ...remarksOf("note", notes)],
  };
  return PlanDocumentSchema.parse(doc);
}
