import type { BandView, PlanRequest, PlanResponse } from "../../../lib/tools/craftPlannerContract";
import type { BaseLinkRequest } from "../../../lib/tools/craftPlannerContractStart";
import { compactNames } from "../../../lib/tools/modNames";
import {
  genericText,
  picks,
  poolReady,
  targetIndex,
  toRequest,
  type CarriedPick,
  type PlannerInput,
  type PoolFamily,
  type Pools,
  type SidePool,
  type Side,
  type SlotPick,
  type Slots,
  type StartInput,
} from "./plannerModel";

/**
 * Pure model of the two P1 inputs: mod pools ("any k of these n") per side, and where the plan
 * starts (let the planner compare / a clean base / a base the player buys carrying wanted mods).
 * The base price goes to the server: a cheap base makes "one try, then a new base" worth it, a dear one
 * doesn't. Typing a price never re-plans by itself; it marks the plan as out of date.
 */

export const DEFAULT_START: StartInput = { mode: "compare", carried: [], fractured: true, askDiv: null, priced: null, note: null };

export const CARRIED_CLEARED_NOTE = "The mod you picked for the bought base is no longer on your item: pick another, or leave none and the planner chooses.";

const NO_ASK = { askDiv: null, priced: null } as const;

/** The exact mods a pick stands for (a pool: any of its candidates). */
const modsOf = (input: PlannerInput, c: CarriedPick): string[] =>
  c.kind === "slot" ? [input.slots[c.side][c.slot]?.minModId ?? ""] : (input.pools[c.side]?.candidates.map((p) => p.minModId) ?? []);

/** Everything that makes the bought base the one a price was typed for, plus the mods that must end up fractured (they rule bases out). */
function pricedBaseKey(input: PlannerInput): string {
  const { mode, carried, fractured, priced } = input.start;
  const from = carried.length > 0 && mode === "bought" ? { carried, fractured } : priced;
  const mustFracture = (["prefix", "suffix"] as const).flatMap((s) => input.slots[s].flatMap((p) => (p?.fractured ? [p.minModId] : [])));
  return JSON.stringify([mode, input.itemClass, input.base, input.ilvl, mustFracture, from ? [from.fractured, from.carried.map((c) => modsOf(input, c)).sort()] : null]);
}

/** The one rule for a typed price: any edit that makes it another base (base, item level, mods, tier, fractured) forgets it. */
export function keepAsk(before: PlannerInput, after: PlannerInput): PlannerInput {
  const { askDiv } = after.start;
  if (askDiv == null || askDiv !== before.start.askDiv || pricedBaseKey(before) === pricedBaseKey(after)) return after;
  return { ...after, start: { ...after.start, ...NO_ASK } };
}

/** The same wanted mod in a slot: a tier change keeps it, another family (or source) is another mod. */
const sameMod = (a: SlotPick | null | undefined, b: SlotPick | null | undefined): boolean => a != null && b != null && a.family === b.family && a.side === b.side && a.source === b.source;

/**
 * The item with new slot picks. A carried pick whose slot emptied or now holds another mod is
 * dropped (left in, it would point at nothing and the planner would quietly pick its own mod), and
 * the start says so.
 */
export function withSlots(input: PlannerInput, slots: Slots): PlannerInput {
  const kept = input.start.carried.filter((c) => c.kind === "pool" || sameMod(input.slots[c.side][c.slot], slots[c.side][c.slot]));
  const dropped = kept.length < input.start.carried.length;
  return { ...input, slots, start: dropped ? { ...input.start, carried: kept, note: CARRIED_CLEARED_NOTE } : input.start };
}

/**
 * The item with a side's pool set (or cleared): the side's single-mod slots shrink to what the pool
 * leaves (cap − need), keeping what still fits; turning a pool on moves the side's ordinary picks in
 * as its first candidates. A carried choice that pointed at a moved slot is dropped.
 */
export function withPool(input: PlannerInput, side: Side, pool: SidePool | null, cap: number): PlannerInput {
  const need = pool ? Math.max(1, Math.min(pool.need, cap, Math.max(pool.candidates.length, 1))) : 0;
  const next = pool ? { ...pool, need } : null;
  const kept = input.slots[side].filter((x): x is SlotPick => x != null && !next?.candidates.some((c) => c.family === x.family)).slice(0, cap - need);
  const list = [...kept, ...Array.from({ length: cap - need - kept.length }, () => null)];
  return { ...input, slots: { ...input.slots, [side]: list }, pools: { ...input.pools, [side]: next }, start: { ...input.start, carried: [] } };
}

/** Pool mode on: the side's ordinary picks become the first candidates ("any of these"), needing as many as there were. */
export function poolFromSide(slots: Slots, side: Side): SidePool {
  const natural = slots[side].filter((x): x is SlotPick => x != null && x.source === "natural").map((x) => ({ ...x, fractured: false }));
  return { candidates: natural, need: Math.max(1, natural.length) };
}

/** Why the pools can't be planned yet (empty = fine). */
export function poolProblems(pools: Pools): string[] {
  return (["prefix", "suffix"] as const).flatMap((side) => {
    const p = pools[side];
    if (!p) return [];
    if (p.candidates.length < 2) return [`the ${side} pool needs at least two mods`];
    return p.need > p.candidates.length ? [`the ${side} pool needs more mods than it holds`] : [];
  });
}

/**
 * What "Plan it" sends: the primary plan (clean when comparing, else the chosen start) and, when
 * comparing, the bought-base plan with the planner's own pick of what the base carries.
 */
export function requestsFor(input: PlannerInput): { primary: PlanRequest; bought: PlanRequest | null } {
  const base = toRequest(input);
  const s = input.start;
  if (s.mode === "clean") return { primary: base, bought: null };
  if (s.mode === "bought") return { primary: { ...base, start: boughtStart(input.slots, input.pools, s) }, bought: null };
  return { primary: base, bought: { ...base, start: boughtStart(input.slots, input.pools, { ...s, carried: [] }) } };
}

/** The request index of a pool's first slot: single targets come first, then the prefix pool's slots, then the suffix pool's. */
export function poolSlot0(slots: Slots, pools: Pools, side: Side): number {
  const singles = picks(slots).length;
  return side === "prefix" ? singles : singles + (poolReady(pools.prefix) ? pools.prefix.need : 0);
}

/** A carried pick → the request's slot index (null when it no longer points at anything). */
export function carriedRef(slots: Slots, pools: Pools, c: CarriedPick): number | null {
  if (c.kind === "slot") return targetIndex(slots, c.side, c.slot);
  return poolReady(pools[c.side]) ? poolSlot0(slots, pools, c.side) : null;
}

/**
 * The bought start as the server takes it: the player's chips, else the picked base the price was typed
 * for, else the planner's own pick, which goes without a price (nobody priced that base yet).
 */
export function boughtStart(slots: Slots, pools: Pools, s: StartInput): NonNullable<PlanRequest["start"]> {
  const from = s.carried.length > 0 ? s : s.askDiv != null ? s.priced : null;
  const refs = (from?.carried ?? []).map((c) => carriedRef(slots, pools, c)).filter((r): r is number => r != null);
  if (!from || refs.length === 0) return { kind: "bought", carried: null, askDiv: null };
  return { kind: "bought", carried: refs.map((ref) => ({ ref, fractured: from.fractured })), askDiv: s.askDiv };
}

/** The pick on the item a plan's carried mod stands for, by its exact mod; null when the item changed since. */
function pickOf(input: PlannerInput, modIds: readonly string[]): CarriedPick | null {
  for (const side of ["prefix", "suffix"] as const) {
    const slot = input.slots[side].findIndex((p) => p != null && modIds.includes(p.minModId));
    if (slot >= 0) return { kind: "slot", side, slot };
    if (input.pools[side]?.candidates.some((p) => modIds.includes(p.minModId))) return { kind: "pool", side };
  }
  return null;
}

/** A result card as pricing sees it: the request it answers and the start it shows. */
export interface PricedCard {
  req: PlanRequest;
  start: PlanResponse["start"];
}

/** A request without its start: the wanted item itself (toRequest builds it, so the key order is stable). */
const itemOf = ({ start: _start, ...item }: PlanRequest): string => JSON.stringify(item);

/** The picks on the item the card's base carries, or null when that base is not the one a new plan would start from. */
function cardPicks(input: PlannerInput, { req, start }: PricedCard): readonly CarriedPick[] | null {
  if (start.kind !== "bought" || itemOf(req) !== itemOf(toRequest(input))) return null;
  const picks = start.carried.map((c) => pickOf(input, c.modIds)).filter((c): c is CarriedPick => c != null);
  if (picks.length !== start.carried.length) return null;
  const chips = input.start.mode === "bought" ? input.start.carried : [];
  const names = (list: readonly CarriedPick[]): string => JSON.stringify(list.map((c) => modsOf(input, c)).sort());
  const same = names(chips) === names(picks) && input.start.fractured === start.carried.some((c) => c.fractured);
  return chips.length === 0 || same ? picks : null;
}

/**
 * What a price typed on a result card changes: it belongs to the base that card shows, so the next plan
 * starts from that one. Null = the item changed under the card, so its base can't be priced any more.
 */
export function askPatch(input: PlannerInput, card: PricedCard | null, askDiv: number | null): Partial<StartInput> | null {
  const carried = card ? cardPicks(input, card) : null;
  if (!carried || card?.start.kind !== "bought") return null;
  if (askDiv == null) return NO_ASK;
  if (input.start.mode === "bought" && input.start.carried.length > 0) return { askDiv };
  return { askDiv, priced: { carried, fractured: card.start.carried.some((c) => c.fractured) } };
}

/** Materials + the bases bought at the player's price; null until both are known. */
export function totalWithBase(plan: Pick<PlanResponse, "totals" | "start">, askDiv: number | null): BandView | null {
  const t = plan.totals.div;
  if (plan.start.kind !== "bought" || !t || askDiv == null) return null;
  const b = plan.start.buys;
  return { point: t.point + b.point * askDiv, low: t.low + b.low * askDiv, high: t.high + b.high * askDiv };
}

/**
 * Which compare card earns the "cheaper" badge. Both totals counting the base: the lower wins. A
 * clean total still lacks its base, which can only add to it — so a bought total (base included)
 * under it is cheaper whatever that base costs; the clean plan never wins on an incomplete total.
 */
export function cheaperPlan(primary: Pick<PlanResponse, "totals" | "start"> | null, bought: Pick<PlanResponse, "totals" | "start"> | null, askDiv: number | null): "primary" | "bought" | null {
  const tb = bought ? totalWithBase(bought, askDiv) : null;
  if (!primary || !tb) return null;
  const withBase = totalWithBase(primary, askDiv);
  if (!withBase) return primary.start.kind === "clean" && primary.totals.div && tb.point < primary.totals.div.point ? "bought" : null;
  return withBase.point < tb.point ? "primary" : tb.point < withBase.point ? "bought" : null;
}

/** The trade search body for a plan's bought base (what the base-link route takes). */
export function baseLinkRequest(plan: PlanResponse): BaseLinkRequest | null {
  if (plan.start.kind !== "bought") return null;
  return { itemClass: plan.base.itemClass, base: plan.base.name, ilvl: plan.base.ilvl, rarity: plan.start.rarity, carried: plan.start.carried.map((c) => ({ modIds: c.modIds, fractured: c.fractured })) };
}

/** A short name for a chip: "Adds # to # Cold damage to Attacks" for a slot, "any of the 4 prefix pool mods" for a pool. */
export function carriedLabel(slots: Slots, pools: Pools, c: CarriedPick, familyText: (p: SlotPick) => string): string {
  if (c.kind === "pool") return `any of the ${pools[c.side]?.candidates.length ?? 0} ${c.side} pool mods`;
  const pick = slots[c.side][c.slot];
  return pick ? familyText(pick) : "(empty slot)";
}

export { compactNames };

/** Pool rows read "any of: Adds # to # Cold · Fire · … damage to Attacks" (family names, the minimum tier is on the chips). */
export function poolRowText(pool: SidePool, familyOf: (p: SlotPick) => PoolFamily | null): string {
  const names = pool.candidates.map((c) => {
    const f = familyOf(c);
    const best = f?.tiers.find((t) => t.modId === c.minModId)?.text ?? c.minModId;
    return genericText(best.split("\n")[0] ?? best);
  });
  return `any of: ${compactNames(names)}`;
}

/** A carried mod of a plan's bought base, short: its family name, or the pool's names in one line. */
export function carriedText(plan: PlanResponse, ref: number): string {
  const t = plan.targets[ref];
  if (!t) return "";
  const names = (t.candidates.length > 0 ? t.candidates.map((c) => c.text) : [t.text]).map((x) => genericText(x.split("\n")[0] ?? x));
  return t.candidates.length > 0 ? `one of ${compactNames(names)}` : (names[0] ?? "");
}
