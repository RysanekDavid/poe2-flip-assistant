import type { CraftCatalog } from "../../tools/craftmoves/catalog";
import { priceAtStep, type PriceStep } from "../pricing/steps";
import { sitePhysicalDps, type WeaponBase } from "../pricing/weaponDps";
import type { CompiledTarget } from "./compile";
import { amountOf, type EngineQuote, type ItemValue, type QuoteEnd, type RollRule, type SalePrep, type Sold } from "./prices";
import { allSlots } from "./state";
import type { EngineState, MaterialUse } from "./types";
import { addsDamage, percentRolls, rollBook, rollsOfMods, type Damage, type PercentRoll, type Roll, type SideOf, type TierRolls } from "./weaponRolls";

/**
 * A physical weapon sells by its physical DPS, the number buyers search by, plus what they pay for
 * one side mod. The value of an item is the expected price over the rolls its mods can have, sold
 * with a rune in every free socket, with Divine Orbs where another roll is worth more than the orb.
 * A magic weapon is a base to craft on, and sells by the % physical damage it rolled.
 */

/** A mod without physical damage that buyers pay for, measured at some DPS steps. */
export interface SideMod {
  id: string;
  /** The mod as the game words it. */
  label: string;
  /** Modifiers that count as it. */
  modIds: ReadonlySet<string>;
  /** Lowest step first: what the mod adds to the ask of a weapon with at least this much DPS. */
  adds: ReadonlyArray<{ at: number } & Record<QuoteEnd, number>>;
}

/** One rune and what a socket costs to fill with it. */
export interface Rune {
  physicalPct: number;
  cost: number;
  /** What `cost` buys: the rune, and the orb that makes the socket. */
  materials: readonly MaterialUse[];
}

/** Ask for a magic base with at least this much "% increased Physical Damage". */
export interface MagicStep {
  at: number;
  quote: EngineQuote;
}

export interface WeaponSaleInput {
  cat: CraftCatalog;
  target: CompiledTarget;
  base: WeaponBase;
  league: string;
  /** Measured asks for "at least this much physical DPS". */
  steps: readonly PriceStep[];
  /** Side mods with a measured price. An item with several is paid for the best one only. */
  sideMods: readonly SideMod[];
  /** Asks for a magic base, one per search. */
  magic: readonly MagicStep[];
  /** Share of the ask a seller is assumed to get. Asks are not sales; this is a visible assumption. */
  saleShare: number;
  /** Goes into every socket the craft left free. */
  rune: Rune;
  /** Price of one Divine Orb: 1 by definition of the unit, a parameter for tests. */
  divine?: number;
  end?: QuoteEnd;
}

export interface WeaponValue extends ItemValue {
  /** Mean physical DPS as the trade site shows it; null for magic and white items. */
  pdps: number | null;
  /** Chance that the item is worth divining before the sale, over the tiers it can have. */
  divined: number;
  /** Rares: every physical DPS it can have with runes in all sockets, before any Divine Orb. */
  dps?: () => readonly DpsRoll[];
}

/** What a rare with this DPS, these side mods and this many free sockets brings; null below the lowest priced step. */
export type SaleCurve = (pdps: number, sides: readonly string[], sockets: number) => number | null;

const ASSUMED_QUALITY = 20;
const QUIET: readonly string[] = [];

/**
 * What the best side mod adds at this DPS. Rule: the add of the highest measured step at or below the
 * weapon's DPS, unchanged above the last step and nothing below the first, so it is never more than
 * a measured difference and a price for strong weapons is never read into weaker ones.
 */
export function sideAdd(mods: readonly SideMod[], sides: readonly string[], pdps: number, end: QuoteEnd = "value"): number {
  const adds = mods.filter((m) => sides.includes(m.id)).map((m) => [...m.adds].reverse().find((x) => x.at <= pdps)?.[end] ?? 0);
  return Math.max(0, ...adds);
}

export const sideOfMods = (mods: readonly SideMod[]): SideOf => (modId) => mods.find((m) => m.modIds.has(modId))?.id ?? null;

/** What a buyer pays for a rare with this DPS and these side mods; null below the lowest priced step. */
export type PaidCurve = (pdps: number, sides: readonly string[]) => number | null;

/** Price by whole DPS, so the price steps are interpolated once and not for every roll. */
export function paidCurve(i: WeaponSaleInput): PaidCurve {
  const quotes = new Map<number, number | null>();
  const whole = (dps: number): number | null => {
    const known = quotes.get(dps);
    if (known !== undefined) return known;
    const made = amountOf(priceAtStep(i.league, i.steps, dps), i.end);
    quotes.set(dps, made);
    return made;
  };
  return (pdps, sides) => {
    const [a, b] = [whole(Math.floor(pdps)), whole(Math.ceil(pdps))];
    if (a == null || b == null) return null;
    const ask = a + (b - a) * (pdps - Math.floor(pdps)) + (sides.length > 0 ? sideAdd(i.sideMods, sides, pdps, i.end) : 0);
    return ask * i.saleShare;
  };
}

/** The same with the runes for the free sockets paid for. */
export function saleCurve(i: WeaponSaleInput): SaleCurve {
  const paid = paidCurve(i);
  return (pdps, sides, sockets) => {
    const all = paid(pdps, sides);
    return all == null ? null : Math.max(0, all - i.rune.cost * sockets);
  };
}

export function weaponDps(base: WeaponBase, runePct: number, r: Damage): number {
  return sitePhysicalDps(base, { physicalPct: r.physicalPct, flatMin: r.flat, flatMax: r.flat, attackSpeedPct: r.attackSpeedPct, runePhysicalPct: runePct, quality: ASSUMED_QUALITY });
}

interface Priced {
  p: number;
  pdps: number;
  /** 0 where nobody knows the price; `known` tells. */
  price: number;
  known: boolean;
}

interface Kept {
  value: number;
  keepFrom: number;
}

/**
 * Selling with the option to divine first. For a rule "keep any roll worth at least t" the item
 * brings E[price | kept] minus the orbs used on the way, (1 - P(kept)) / P(kept); the best t wins.
 */
export function withDivines(rolls: ReadonlyArray<Pick<Priced, "p" | "price">>, orb: number): Kept {
  const mean = rolls.reduce((n, r) => n + r.p * r.price, 0);
  const sorted = [...rolls].sort((a, b) => b.price - a.price);
  let [value, keepFrom] = [mean, -Infinity];
  let [p, sum] = [0, 0];
  for (const r of sorted) {
    p += r.p;
    sum += r.p * r.price;
    const w = (sum - (1 - p) * orb) / p;
    if (w > value + 1e-9) [value, keepFrom] = [w, r.price];
  }
  return { value, keepFrom };
}

/** What a sale depends on besides the damage rolls. */
interface Extras {
  sides: readonly string[];
  sockets: number;
}

export interface DpsRoll {
  p: number;
  pdps: number;
}

/** Loose mods of settled tiers on top of settled fractured values: what divining is decided on. */
const dpsOf = (i: WeaponSaleInput, sockets: number, fixed: Damage, loose: readonly Roll[]): DpsRoll[] => loose.map((r) => ({
  p: r.p,
  pdps: weaponDps(i.base, i.rune.physicalPct * sockets, { physicalPct: fixed.physicalPct + r.physicalPct, flat: fixed.flat + r.flat, attackSpeedPct: fixed.attackSpeedPct + r.attackSpeedPct }),
}));

const priceRolls = (curve: SaleCurve, x: Extras, rolls: readonly DpsRoll[]): Priced[] => rolls.map(({ p, pdps }) => {
  const price = curve(pdps, x.sides, x.sockets);
  return { p, pdps, price: price ?? 0, known: price != null };
});

export type DivineAdvice = (fixed: Damage, looseMods: readonly string[], extras: Extras) => number | null;

/** The physical DPS to keep divining up to, once the mods' tiers and any fractured values are known. */
export function divineAdvice(i: WeaponSaleInput, curve: SaleCurve): DivineAdvice {
  const known = new Map<string, readonly Roll[]>();
  return (fixed, looseMods, extras) => {
    // only mods with damage: told apart by the others too, millions of items would each keep a list of their own
    const key = looseMods.filter((id) => addsDamage(i.cat.mods[id]!)).sort().join(",");
    const loose = known.get(key) ?? rollsOfMods(i.cat, looseMods);
    known.set(key, loose);
    return limitOf(priceRolls(curve, extras, dpsOf(i, extras.sockets, fixed, loose)), i.divine ?? 1).below;
  };
}

interface Limit {
  value: number;
  keepFrom: number;
  /** Physical DPS to divine up to; null when the item is sold with the rolls it has. */
  below: number | null;
  /** Orbs that takes on average. */
  used: number;
}

function limitOf(rolls: readonly Priced[], orb: number): Limit {
  const { value, keepFrom } = withDivines(rolls, orb);
  if (keepFrom === -Infinity) return { value, keepFrom, below: null, used: 0 };
  const kept = rolls.filter((r) => r.price >= keepFrom);
  const chance = kept.reduce((n, r) => n + r.p, 0);
  return { value, keepFrom, below: Math.min(...kept.map((r) => r.pdps)), used: (1 - chance) / chance };
}

/** Worse items can't bring more than the cheapest measured step. */
function lowestPrice(i: WeaponSaleInput, curve: SaleCurve): number {
  const at = i.steps.filter((s) => s.quote.status !== "unknown").map((s) => s.at).sort((a, b) => a - b)[0];
  return at == null ? 0 : (curve(at, [], 0) ?? 0);
}

interface SettledRolls extends Pick<TierRolls, "p" | "fixed" | "told"> {
  rolls: readonly DpsRoll[];
  /** What the limit for divining is set by, and the orbs are counted by. Made anew each time: kept, they fill gigabytes. */
  fine: () => readonly DpsRoll[];
}

function oneOf<T extends { p: number }>(list: readonly T[], random: () => number): T {
  let left = random();
  for (const x of list) {
    left -= x.p;
    if (left < 0) return x;
  }
  return list[list.length - 1]!;
}

/** Sells one real item: its tiers are settled, and it is divined until the roll is worth keeping. */
function drawRare(i: WeaponSaleInput, curve: SaleCurve, settled: readonly SettledRolls[], x: Extras): (random: () => number) => Sold {
  const [orb, runes] = [i.divine ?? 1, i.rune.cost * x.sockets];
  const known = new Map<SettledRolls, { prices: Float64Array; keepFrom: number }>();
  const look = (one: SettledRolls): { prices: Float64Array; keepFrom: number } => {
    const priced = priceRolls(curve, x, one.fine());
    const made = { prices: Float64Array.from(priced, (r) => r.price), keepFrom: withDivines(priced, orb).keepFrom };
    known.set(one, made);
    return made;
  };
  return (random) => {
    const one = oneOf(settled, random);
    const { prices, keepFrom } = known.get(one) ?? look(one);
    const roll = (): number => prices[Math.floor(random() * prices.length)]!;
    let [spent, sale] = [0, roll()];
    while (sale < keepFrom) [spent, sale] = [spent + orb, roll()];
    // nobody puts runes into an item that brings nothing
    return sale > 0 ? { paid: sale + runes, spent: spent + runes } : { paid: 0, spent };
  };
}

/** What a fractured mod's numbers say about the item: they are settled for good. */
function fixedText(f: Damage): string[] {
  const parts = [f.physicalPct > 0 ? `${Math.round(f.physicalPct)}% increased Physical Damage` : "", f.flat > 0 ? `${Math.round(f.flat)} added Physical Damage` : "", f.attackSpeedPct > 0 ? `${Math.round(f.attackSpeedPct)}% increased Attack Speed` : ""].filter(Boolean);
  return parts.length === 0 ? [] : [`fractured at about ${parts.join(" and ")}`];
}

const DIVINE: MaterialUse = { id: "divine", label: "Divine Orb", qty: 1 };

/** The runes and orbs behind a rare's value, with the rule for the orbs. */
function rarePrep(i: WeaponSaleInput, curve: SaleCurve, settled: readonly SettledRolls[], x: Extras): SalePrep {
  const orb = i.divine ?? 1;
  const rolls = new Map<string, RollRule>();
  let [pays, divines] = [0, 0];
  for (const { p, fine, fixed, told } of settled) {
    const priced = priceRolls(curve, x, fine());
    const { below, used } = limitOf(priced, orb);
    pays += p * (below == null ? priced.reduce((n, r) => n + (r.price > 0 ? r.p : 0), 0) : 1);
    if (below == null) continue;
    divines += p * used;
    const when = [...told.map((ids) => [...new Set(ids.map((id) => i.cat.mods[id]!.text.replaceAll("\n", " / ")))].join(" or ")), ...fixedText(fixed)].sort();
    const key = `${when.join("|")}|${below.toFixed(3)}`;
    rolls.set(key, { when, below, used, chance: p + (rolls.get(key)?.chance ?? 0) });
  }
  const runes = x.sockets === 0 ? [] : i.rune.materials.map((m) => ({ ...m, qty: m.qty * x.sockets }));
  const cost = i.rune.cost * x.sockets;
  return {
    materials: [...runes.map((m) => ({ ...m, qty: m.qty * pays })), ...(divines > 0 ? [{ ...DIVINE, qty: divines }] : [])],
    cost: pays * cost + divines * orb,
    sockets: runes.length === 0 ? null : { materials: runes, cost },
    rolls: [...rolls.values()].sort((a, b) => b.chance - a.chance),
  };
}

function rareValue(i: WeaponSaleInput, curve: SaleCurve, settled: readonly SettledRolls[], x: Extras): WeaponValue {
  let [value, pdps, divined, unsure] = [0, 0, 0, 0];
  for (const { p, rolls } of settled) {
    const priced = priceRolls(curve, x, rolls);
    const best = limitOf(priced, i.divine ?? 1);
    value += p * best.value;
    pdps += p * priced.reduce((n, r) => n + r.p * r.pdps, 0);
    if (best.below != null) divined += p;
    // with divining only rolls worth keeping are sold, and those all have a price
    else unsure += p * priced.reduce((n, r) => n + (r.known ? 0 : r.p), 0);
  }
  const sale = { draw: drawRare(i, curve, settled, x), prep: once(() => rarePrep(i, curve, settled, x)), dps: () => settled.flatMap(({ p, rolls }) => rolls.map((r) => ({ p: p * r.p, pdps: r.pdps }))) };
  // divined items are sold at other rolls than they are found with, and nothing sells below 0: no ask to tell then
  const plain = divined === 0 && value > 0 && settled.every(({ rolls }) => rolls.every((r) => (curve(r.pdps, x.sides, x.sockets) ?? 0) > 0));
  const ask = plain ? { ask: (value + i.rune.cost * x.sockets) / i.saleShare } : {};
  if (unsure === 0) return { value, pdps, divined, unknown: QUIET, ...sale, ...ask };
  const atMost = value + unsure * lowestPrice(i, curve);
  return { value: value > 0 ? value : null, pdps, divined, unknown: ["below the lowest priced physical DPS"], unknownShare: unsure, atMost, ...sale };
}

function once<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

/** One preparation for an item whose unwanted slots may hold different side mods: each rule names the ones it is for. */
function blendPrep(labelOf: (side: string) => string, parts: ReadonlyArray<{ p: number; sides: readonly string[]; v: WeaponValue }>): SalePrep {
  const all = parts.map(({ p, sides, v }) => ({ p, sides, prep: v.prep!() }));
  const used = new Map<string, MaterialUse>();
  const rules = all.flatMap(({ p, sides, prep }) => prep.rolls.map((r) => ({ sides, rule: { ...r, chance: p * r.chance } })));
  const labels = [...new Set(all.flatMap((x) => x.sides))].map(labelOf);
  /** The same limit whatever the unwanted slots hold needs no word about them. */
  const alike = (r: RollRule): RollRule[] => rules.filter((x) => x.rule.when.join() === r.when.join() && Math.round(x.rule.below) === Math.round(r.below)).map((x) => x.rule);
  const named = rules.flatMap(({ sides, rule }): RollRule[] => {
    const same = alike(rule);
    if (same.length === all.length) return same[0] === rule ? [{ ...rule, chance: same.reduce((n, x) => n + x.chance, 0) }] : [];
    return [{ ...rule, when: [...rule.when, ...(sides.length > 0 ? sides.map(labelOf) : [`none of: ${labels.join(", ")}`])] }];
  });
  for (const { p, prep } of all) for (const m of prep.materials) used.set(m.id, { ...m, qty: p * m.qty + (used.get(m.id)?.qty ?? 0) });
  return {
    materials: [...used.values()],
    cost: all.reduce((n, x) => n + x.p * x.prep.cost, 0),
    sockets: all[0]!.prep.sockets,
    rolls: named.sort((a, b) => b.chance - a.chance),
  };
}

/** The mean over the side mods an unwanted slot may turn out to hold. */
function blend(labelOf: (side: string) => string, parts: ReadonlyArray<{ p: number; sides: readonly string[]; v: WeaponValue }>): WeaponValue {
  if (parts.length === 1) return parts[0]!.v;
  const mean = (of: (v: WeaponValue) => number): number => parts.reduce((n, x) => n + x.p * of(x.v), 0);
  const value = mean((v) => v.value ?? 0);
  const share = mean((v) => v.unknownShare ?? 0);
  const sure = { pdps: mean((v) => v.pdps ?? 0), divined: mean((v) => v.divined), draw: (random: () => number): Sold => oneOf(parts, random).v.draw!(random), prep: once(() => blendPrep(labelOf, parts)), dps: parts[0]!.v.dps! };
  if (share === 0) return { ...sure, value, unknown: QUIET, ...(parts.every((x) => x.v.ask != null) ? { ask: mean((v) => v.ask!) } : {}) };
  return { ...sure, value: value > 0 ? value : null, unknown: parts.find((x) => x.v.unknown.length > 0)!.v.unknown, unknownShare: share, atMost: mean((v) => v.atMost ?? v.value ?? 0) };
}

/** What a magic weapon with this roll asks: the best measured step it reaches, never more. Null below them all. */
export function magicAsk(steps: readonly MagicStep[], pct: number, end: QuoteEnd = "value"): number | null {
  const reached = steps.filter((s) => s.at <= pct && s.quote.status !== "unknown").reduce<MagicStep | null>((a, b) => (a && a.at > b.at ? a : b), null);
  return reached && amountOf(reached.quote, end);
}

const NO_MAGIC: WeaponValue = { value: null, pdps: null, divined: 0, unknown: ["no price for this magic or white item"] };

/** The mean over the rolls it can have: the plan decides before anyone looks at the number. */
function magicValue(i: WeaponSaleInput, rolls: readonly PercentRoll[]): WeaponValue {
  const priced = rolls.map(({ p, pct }) => ({ p, ask: magicAsk(i.magic, pct, i.end) }));
  const unsure = priced.reduce((n, r) => n + (r.ask == null ? r.p : 0), 0);
  const asks = i.magic.flatMap((s) => amountOf(s.quote, i.end) ?? []);
  if (rolls.length === 0 || asks.length === 0) return NO_MAGIC;
  const value = priced.reduce((n, r) => n + r.p * (r.ask ?? 0), 0) * i.saleShare;
  const sale = { pdps: null, divined: 0, draw: (random: () => number): Sold => ({ paid: (oneOf(priced, random).ask ?? 0) * i.saleShare, spent: 0 }) };
  if (unsure === 0) return { ...sale, value, unknown: QUIET, ask: value / i.saleShare };
  return { ...sale, value: value > 0 ? value : null, unknown: ["below the lowest priced % physical damage"], unknownShare: unsure, atMost: value + unsure * Math.min(...asks) * i.saleShare };
}

export function weaponValuer(i: WeaponSaleInput): (s: EngineState) => WeaponValue {
  const curve = saleCurve(i);
  const book = rollBook(i.cat, i.target, sideOfMods(i.sideMods));
  const labelOf = (side: string): string => i.sideMods.find((m) => m.id === side)!.label;
  const known = new Map<string, WeaponValue>();
  const rolled = new Map<string, readonly SettledRolls[]>();
  const magic = (s: EngineState): WeaponValue => {
    const key = `M|${allSlots(s).join()}`;
    const made = known.get(key) ?? magicValue(i, percentRolls(i.cat, i.target, s));
    known.set(key, made);
    return made;
  };
  const rare = (s: EngineState, damage: string, sides: readonly string[]): WeaponValue => {
    const key = `${damage}|${sides.join()}`;
    const hit = known.get(key);
    if (hit) return hit;
    const settled = rolled.get(damage) ?? book.rolls(s).map((x: TierRolls) => ({ p: x.p, fixed: x.fixed, told: x.told, rolls: dpsOf(i, s.sockets, x.fixed, x.loose), fine: () => dpsOf(i, s.sockets, x.fixed, x.fine()) }));
    rolled.set(damage, settled);
    const made = rareValue(i, curve, settled, { sides, sockets: s.sockets });
    known.set(key, made);
    return made;
  };
  return (s) => {
    if (s.rarity !== "R") return magic(s);
    const damage = `${s.sockets}|${book.damageKey(s)}`;
    return blend(labelOf, book.sides(s).map(({ p, sides }) => ({ p, sides, v: rare(s, damage, sides) })));
  };
}

export type WeaponValuer = ReturnType<typeof weaponValuer>;
