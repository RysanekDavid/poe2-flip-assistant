import type { AffixSide } from "../../../tools/craftmoves/catalog";
import { addMod, newItem, pick, revealOptions, type HiddenMod, type Item, type Slot } from "./item";
import type { HandlingTimes } from "../handling";
import { materialsOf, REROLL_OMEN } from "./ledger";
import { perform, revealRules, type MoveWorld } from "./moves";

/**
 * Plays a plan on real items. The plan is only asked what to do with the item in hand; every
 * outcome, cost and sale is worked out here.
 */

/** An item as the plan names it. */
export interface ItemView {
  rarity: Item["rarity"];
  prefix: readonly string[];
  suffix: readonly string[];
  maxPrefix: number;
  maxSuffix: number;
  craftedCap: number;
  sockets: number;
  reforged: boolean;
}

export type Decision =
  | { act: string }
  /** `sold`: before the next base is bought, this miss is worth the trouble of selling. */
  | { act: null; exit: "sell" | "stop" | "use" | "new-base" | "buy" | "known"; sold?: boolean };

export interface PlanView {
  decide: (item: ItemView) => Decision;
  /** Index of the option to take, or null to reroll (once). */
  chooseReveal: (item: ItemView, options: readonly ItemView[], canReroll: boolean) => number | null;
}

export interface SimulatorInput {
  world: Omit<MoveWorld, "random" | "tokenOf">;
  plan: PlanView;
  classOf: (modId: string) => string;
  start: { item: ItemView; price: number };
  /** The base bought after a miss, where the item in hand is one of a kind; `start` by default. */
  next?: { item: ItemView; price: number };
  /** Id of the action to begin with, whatever the plan says; the plan decides everything after it. */
  first?: string;
  /** Price of one currency or omen by exchange id; throws on an unknown one. */
  priceOf: (id: string) => number;
  times: HandlingTimes;
  /** One sale: what the buyer pays, and what went into the item right before. */
  sell: (item: Item, random: () => number) => { paid: number; spent: number };
  /** What goes into an item the player keeps; nothing by default. */
  keep?: (item: Item) => number;
  isFull: (item: ItemView) => boolean;
  /** Buy the next base when one ends worthless, so a run is one item sold. */
  again: boolean;
  random: () => number;
}

export interface SimulatorResult {
  runs: number;
  /** Bases, materials and what goes into an item before it is sold or kept; `covered`: the share of runs a budget is enough for. */
  meanSpend: number;
  covered: (budget: number) => number;
  meanSale: number;
  /** Mean of sale minus spend per run. */
  profit: number;
  /** Standard errors of `profit`, `meanSpend` and `meanSale`: spend and sales move together, so the first says little about the others. */
  error: number;
  spendError: number;
  saleError: number;
  /** Mean handling time per run, and bases used. */
  seconds: number;
  bases: number;
  fullHit: number;
}

interface Tally {
  spend: number;
  sale: number;
  seconds: number;
  bases: number;
  full: boolean;
}

const MAX_MOVES = 5_000_000;

/**
 * The Well of Souls as counted on 200 bones: three options, and each after the first is a lich mod 8 times
 * in 100 (docs/research/poe2-crafting-knowledge.md). Written down here again, so that a slip in the
 * solver's own numbers is not repeated by its check.
 */
const REVEALED = { options: 3, lichChance: 0.08 } as const;

function sellItem(i: SimulatorInput, item: Item, tally: Tally): void {
  const { paid, spent } = i.sell(item, i.random);
  tally.sale += paid;
  tally.spend += spent;
  tally.seconds += i.times.sell;
}

export function tokenWith(classOf: (id: string) => string): (s: Slot) => string {
  return (s) => {
    if (s.kind === "mark") return `@${s.floor}`;
    if (s.kind === "hidden") return `?${s.bone}${s.lich ? s.lich[0]! : "-"}`;
    const flags = `${s.crafted ? "c" : ""}${s.desecrated ? "d" : ""}${s.locked ? "l" : ""}`;
    return flags ? `${classOf(s.modId)}:${flags}` : classOf(s.modId);
  };
}

/** Mods nobody chose are taken to come from Greater orbs, as the engine takes them. */
const USUAL_FLOOR = 35;

const LICH_OF: Readonly<Record<string, string>> = { a: "amanamu", k: "kurgal", u: "ulaman" };

/** Puts a real mod on the item for one word of an abstract start: one of the class's mods, by weight. */
function dealMod(i: SimulatorInput, item: Item, side: AffixSide, token: string): void {
  if (token.startsWith("@")) return void item.slots.push({ kind: "mark", side, floor: Number(token.slice(1)) });
  if (token.startsWith("?")) return void item.slots.push({ kind: "hidden", side, bone: token[1] as HiddenMod["bone"], lich: LICH_OF[token[2]!] ?? null });
  const [classId, flags = ""] = token.split(":");
  const has = (flag: string): boolean => flags.includes(flag);
  const free = (groups: readonly string[]): boolean => !item.slots.some((s) => s.kind === "mod" && s.groups.some((g) => groups.includes(g)));
  if (has("c")) {
    const write = pick(i.world.writes.filter((w) => i.classOf(w.modId) === classId && w.side === side && free(w.groups)), () => 1, i.random);
    item.slots.push({ kind: "mod", side, modId: write.modId, level: write.level, groups: write.groups, crafted: true, desecrated: false, locked: has("l") });
    return;
  }
  const all = i.world.pool.families.filter((f) => f.side === side && free(f.groups) && (has("d") || f.lich == null)).flatMap((family) => family.tiers.map((t) => ({ ...t, family }))).filter((t) => i.classOf(t.modId) === classId);
  const high = item.rarity === "R" ? all.filter((t) => t.level >= USUAL_FLOOR) : all;
  const tier = pick(high.length > 0 ? high : all, (t) => t.weight, i.random);
  addMod(item, tier, tier.family, { desecrated: has("d"), locked: has("l") });
}

function dealItem(i: SimulatorInput, view: ItemView): Item {
  const { rarity, maxPrefix, maxSuffix, craftedCap, sockets, reforged } = view;
  const item: Item = { ...newItem(), rarity, maxPrefix, maxSuffix, craftedCap, sockets, reforged };
  // mods of a known kind first, so an unnamed one never takes their group
  const tokens = (["prefix", "suffix"] as const).flatMap((side) => view[side].map((token) => ({ side, token })));
  const vague = (token: string): number => (/^(n[ps]\d|l[ps])(:|$)/.test(token) ? 2 : token.startsWith("x") ? 1 : 0);
  for (const { side, token } of [...tokens].sort((a, b) => vague(a.token) - vague(b.token))) dealMod(i, item, side, token);
  return item;
}

export function viewOf(item: Item, tokenOf: (s: Slot) => string): ItemView {
  const side = (which: AffixSide): string[] => item.slots.filter((s) => s.side === which).map(tokenOf);
  const { rarity, maxPrefix, maxSuffix, craftedCap, sockets, reforged } = item;
  return { rarity, prefix: side("prefix"), suffix: side("suffix"), maxPrefix, maxSuffix, craftedCap, sockets, reforged };
}

/** Shows the options, lets the plan pick, and pays for a reroll when it asks for one, or for the omen up front where every reveal uses it up. */
function reveal(i: SimulatorInput, w: MoveWorld, item: Item, tally: Tally, act: string): void {
  const [upFront, armed] = [w.rules.echoes === "every-reveal", act === "reveal.echoes"];
  if (armed && !upFront) throw new Error("simulator: the reroll omen is paid for at the reroll");
  tally.spend += materialsOf(act).reduce((n, id) => n + i.priceOf(id), 0);
  const hidden = item.slots.find((s): s is HiddenMod => s.kind === "hidden");
  if (!hidden) throw new Error("simulator: nothing to reveal");
  const view = viewOf(item, w.tokenOf);
  item.slots.splice(item.slots.indexOf(hidden), 1);
  for (const canReroll of upFront && !armed ? [false] : [true, false]) {
    tally.seconds += i.times.reveal;
    const options = revealOptions(w.pool, item, hidden, revealRules(w, hidden, REVEALED.options, REVEALED.lichChance), w.random);
    const results = options.map(({ tier, family }) => {
      const next: Item = { ...item, slots: [...item.slots] };
      addMod(next, tier, family, { desecrated: true });
      return next;
    });
    const choice = i.plan.chooseReveal(view, results.map((r) => viewOf(r, w.tokenOf)), canReroll);
    if (choice != null) {
      item.slots = results[choice]!.slots;
      return;
    }
    if (!upFront) tally.spend += i.priceOf(REROLL_OMEN);
  }
  throw new Error("simulator: the plan rerolled twice");
}

function oneRun(i: SimulatorInput, w: MoveWorld): Tally {
  const tally: Tally = { spend: i.start.price, sale: 0, seconds: i.times.buy, bases: 1, full: false };
  const next = i.next ?? i.start;
  let item = dealItem(i, i.start.item);
  for (let n = 0; n < MAX_MOVES; n++) {
    const view = viewOf(item, w.tokenOf);
    const d: Decision = n === 0 && i.first != null ? { act: i.first } : i.plan.decide(view);
    if (d.act == null) {
      if (d.exit === "new-base" || (d.exit === "stop" && i.again)) {
        if (d.sold) sellItem(i, item, tally);
        tally.spend += next.price;
        tally.seconds += i.times.buy;
        tally.bases++;
        item = dealItem(i, next.item);
        continue;
      }
      if (d.exit === "sell") sellItem(i, item, tally);
      if (d.exit === "use") tally.spend += i.keep?.(item) ?? 0;
      return { ...tally, full: i.isFull(view) };
    }
    if (d.act.startsWith("reveal")) reveal(i, w, item, tally, d.act);
    else {
      tally.spend += materialsOf(d.act).reduce((n, id) => n + i.priceOf(id), 0);
      tally.seconds += i.times.click;
      perform(w, item, d.act);
    }
  }
  throw new Error("simulator: a run does not end");
}

export function simulate(i: SimulatorInput, runs: number): SimulatorResult {
  const w: MoveWorld = { ...i.world, random: i.random, tokenOf: tokenWith(i.classOf) };
  let [spend, sale, full, seconds, bases] = [0, 0, 0, 0, 0];
  const squares = { profit: 0, spend: 0, sale: 0 };
  const spends = new Float64Array(runs);
  for (let n = 0; n < runs; n++) {
    const r = oneRun(i, w);
    spend += r.spend;
    spends[n] = r.spend;
    sale += r.sale;
    seconds += r.seconds;
    bases += r.bases;
    squares.profit += (r.sale - r.spend) ** 2;
    squares.spend += r.spend ** 2;
    squares.sale += r.sale ** 2;
    if (r.full) full += 1;
  }
  const profit = (sale - spend) / runs;
  const errorOf = (sum: number, mean: number): number => Math.sqrt(Math.max(0, sum / runs - mean ** 2) / runs);
  const errors = { error: errorOf(squares.profit, profit), spendError: errorOf(squares.spend, spend / runs), saleError: errorOf(squares.sale, sale / runs) };
  return { runs, meanSpend: spend / runs, covered: (budget) => spends.reduce((n, x) => n + (x <= budget ? 1 : 0), 0) / runs, meanSale: sale / runs, profit, ...errors, seconds: seconds / runs, bases: bases / runs, fullHit: full / runs };
}
