import type { CatalogMod, CraftCatalog } from "../../tools/craftmoves/catalog";
import { isWanted, type CompiledTarget } from "./compile";
import { allSlots, slotInfo } from "./state";
import type { EngineState } from "./types";

/**
 * What the mods of an item add to its physical damage, as distributions. A slot knows its class,
 * not its roll, and prices rise faster than damage, so an average roll would undervalue the item:
 * every mod keeps three weighted rolls with the mean and spread of the real ones.
 *
 * A slot doesn't say what rolled it either. An unwanted mod counts as rolled by a Greater orb, as it
 * does for Omen of Whittling: its low tiers would otherwise drag down items no such orb can make.
 * Wanted classes leave no room for that guess, as long as a class ends at a tier no floor cuts off.
 */

export interface Damage {
  /** "% increased Physical Damage" of the weapon. */
  physicalPct: number;
  /** Middle of "Adds # to # Physical Damage". */
  flat: number;
  /** "% increased Attack Speed" of the weapon. */
  attackSpeedPct: number;
}

export interface Roll extends Damage {
  p: number;
}

export const NO_DAMAGE: Damage = { physicalPct: 0, flat: 0, attackSpeedPct: 0 };

/** Mean and variance of what one mod of a known tier rolls. */
interface TierDamage {
  mean: Damage;
  variance: Damage;
}

const STAT = { pct: "local_physical_damage_+%", min: "local_minimum_added_physical_damage", max: "local_maximum_added_physical_damage", speed: "local_attack_speed_+%" } as const;

export const addsDamage = (m: CatalogMod): boolean => m.stats.some((s) => Object.values(STAT).some((id) => id === s.id));

/** Whole numbers from min to max, all equally likely. */
function uniform(m: CatalogMod, id: string): { mean: number; variance: number } {
  const s = m.stats.find((x) => x.id === id);
  if (!s) return { mean: 0, variance: 0 };
  return { mean: (s.min + s.max) / 2, variance: ((s.max - s.min + 1) ** 2 - 1) / 12 };
}

function damageOf(m: CatalogMod): TierDamage {
  const [pct, min, max, speed] = [uniform(m, STAT.pct), uniform(m, STAT.min), uniform(m, STAT.max), uniform(m, STAT.speed)];
  return {
    mean: { physicalPct: pct.mean, flat: (min.mean + max.mean) / 2, attackSpeedPct: speed.mean },
    // the two ends of flat damage roll apart from each other
    variance: { physicalPct: pct.variance, flat: (min.variance + max.variance) / 4, attackSpeedPct: speed.variance },
  };
}

/** Gauss-Legendre: three points that carry a uniform spread's mean, variance and next moments. */
const NODES = [{ at: -Math.sqrt(1.8), p: 5 / 18 }, { at: 0, p: 8 / 18 }, { at: Math.sqrt(1.8), p: 5 / 18 }] as const;

interface Node {
  /** In standard deviations from the mean. */
  at: number;
  p: number;
}

const FINE = 9;
/**
 * Evenly spread points with a uniform spread's variance. Three points put the mean value of an item right, but
 * the share of rolls below a limit only to the nearest ninth or so, and that share is the number of Divine Orbs.
 */
const FINE_NODES: readonly Node[] = Array.from({ length: FINE }, (_, k) => ({ at: (Math.sqrt(3) * (2 * k + 1 - FINE)) / Math.sqrt(FINE ** 2 - 1), p: 1 / FINE }));

/** Every combination of the nodes' rolls. */
function rollsOf(mods: readonly TierDamage[], nodes: readonly Node[] = NODES): Roll[] {
  return mods.reduce<Roll[]>(
    (acc, { mean, variance }) => acc.flatMap((r) => nodes.map(({ at, p }) => ({
      p: r.p * p,
      physicalPct: r.physicalPct + mean.physicalPct + at * Math.sqrt(variance.physicalPct),
      flat: r.flat + mean.flat + at * Math.sqrt(variance.flat),
      attackSpeedPct: r.attackSpeedPct + mean.attackSpeedPct + at * Math.sqrt(variance.attackSpeedPct),
    }))),
    [{ p: 1, ...NO_DAMAGE }],
  );
}

/** Rolls of mods whose tiers are known by id, fine enough to set a limit by. */
export const rollsOfMods = (cat: CraftCatalog, modIds: readonly string[]): Roll[] => rollsOf(modIds.map((id) => cat.mods[id]!).filter(addsDamage).map(damageOf), FINE_NODES);

type Origin = "crafted" | "desecrated" | "plain";

/** Which side mod (see weaponValue.ts) a modifier counts as, by mod id; null for most. */
export type SideOf = (modId: string) => string | null;

/** One tier a slot may hold; null = a mod without physical damage, or without a side price. */
interface Tier {
  p: number;
  damage: TierDamage | null;
  side: string | null;
  /** The modifiers it stands for: one, or the tiers averaged into it. Empty without damage. */
  modIds: readonly string[];
}

/** Tiers told apart per class; the nearest are averaged. Each multiplies the work per item. */
const MAX_TIERS = 3;

/** Rough size of a tier on a bow, only to sort and to find neighbours. */
const size = (t: Tier): number => (t.damage ? (100 + t.damage.mean.physicalPct) * (70 + t.damage.mean.flat) * (100 + t.damage.mean.attackSpeedPct) : 700_000);

function average(a: Tier, b: Tier): Tier {
  const p = a.p + b.p;
  const { side } = a;
  if (!a.damage && !b.damage) return { p, damage: null, side, modIds: [] };
  const none: TierDamage = { mean: NO_DAMAGE, variance: NO_DAMAGE };
  const [x, y] = [a.damage ?? none, b.damage ?? none];
  const mix = (u: Damage, v: Damage): Damage => ({
    physicalPct: (u.physicalPct * a.p + v.physicalPct * b.p) / p,
    flat: (u.flat * a.p + v.flat * b.p) / p,
    attackSpeedPct: (u.attackSpeedPct * a.p + v.attackSpeedPct * b.p) / p,
  });
  return { p, side, modIds: [...a.modIds, ...b.modIds], damage: { mean: mix(x.mean, y.mean), variance: mix(x.variance, y.variance) } };
}

/** Tiers with and without a side price stay apart, whatever their damage. */
function mergeTiers(tiers: readonly Tier[]): Tier[] {
  return [...new Set(tiers.map((t) => t.side))].flatMap((side) => mergeAlike(tiers.filter((t) => t.side === side)));
}

function mergeAlike(tiers: readonly Tier[]): Tier[] {
  const list = [...tiers].filter((x) => x.p > 0).sort((a, b) => size(a) - size(b));
  while (list.length > 1) {
    const gaps = list.slice(1).map((x, i) => size(x) - size(list[i]!));
    const at = gaps.indexOf(Math.min(...gaps));
    if (list.length <= MAX_TIERS && gaps[at]! > 0) break;
    list.splice(at, 2, average(list[at]!, list[at + 1]!));
  }
  return list;
}

interface ModChance {
  modId: string;
  p: number;
}

/** Modifier level an unwanted mod is taken to have at least: a Greater orb's floor. */
const USUAL_FLOOR = 35;

/** The mods a slot of this class can hold, by weight. */
function classMods(t: CompiledTarget, classId: string, origin: Origin): ModChance[] {
  const share = (mods: ReadonlyArray<{ modId: string; weight: number }>, part: number): ModChance[] => {
    const total = mods.reduce((n, m) => n + m.weight, 0);
    return mods.map(({ modId, weight }) => ({ modId, p: (weight * part) / total }));
  };
  if (origin === "crafted") return share(t.writes.filter((w) => w.classId === classId).map((w) => ({ modId: w.modId, weight: 1 })), 1);
  const tiers = (lich: boolean): Array<{ modId: string; weight: number; level: number }> => t.families.filter((f) => (f.lich != null) === lich).flatMap((f) => f.tiers).filter((x) => x.classId === classId);
  const all = tiers(false);
  const high = origin === "plain" && !isWanted(t.classes.get(classId)!) ? all.filter((x) => x.level >= USUAL_FLOOR) : [];
  // a class that lies wholly below the floor can't come from such an orb
  const ordinary = high.length > 0 ? high : all;
  const lich = origin === "desecrated" ? tiers(true) : [];
  // a class that mixes lich and ordinary mods hides which one it was: half each
  const part = ordinary.length > 0 && lich.length > 0 ? 0.5 : 1;
  return [...share(ordinary, part), ...share(lich, part)];
}

const classTiers = (cat: CraftCatalog, t: CompiledTarget, sideOf: SideOf, classId: string, origin: Origin): Tier[] =>
  mergeTiers(classMods(t, classId, origin).map(({ modId, p }) => {
    const damages = addsDamage(cat.mods[modId]!);
    return { p, damage: damages ? damageOf(cat.mods[modId]!) : null, side: sideOf(modId), modIds: damages ? [modId] : [] };
  }));

export interface PercentRoll {
  p: number;
  /** "% increased Physical Damage", a whole number. */
  pct: number;
}

/** Exact rolls of % physical damage on a magic item: it has one prefix, so one mod at most. Empty without any. */
export function percentRolls(cat: CraftCatalog, t: CompiledTarget, s: EngineState): PercentRoll[] {
  const out = new Map<number, number>();
  for (const token of allSlots(s)) {
    const i = slotInfo(token);
    if (i.kind !== "mod") continue;
    for (const { modId, p } of classMods(t, i.classId, i.crafted ? "crafted" : i.desecrated ? "desecrated" : "plain")) {
      const stat = cat.mods[modId]!.stats.find((x) => x.id === STAT.pct);
      if (stat) for (let pct = stat.min; pct <= stat.max; pct++) out.set(pct, (out.get(pct) ?? 0) + p / (stat.max - stat.min + 1));
    }
  }
  return [...out].map(([pct, p]) => ({ pct, p }));
}

/** One settled combination of tiers: a tier is fixed when the mod lands, only its roll can change. */
interface ItemTiers {
  p: number;
  /** Fractured mods: a Divine Orb leaves their values alone. */
  locked: readonly TierDamage[];
  loose: readonly TierDamage[];
  told: TierRolls["told"];
}

/** What an item may hold besides damage: a set of side mods and its chance. */
export interface ItemSides {
  p: number;
  sides: readonly string[];
}

/** Every combination of settled tiers of an item, with the rolls of its loose mods worked out. */
export interface TierRolls {
  p: number;
  fixed: Damage;
  loose: readonly Roll[];
  /** The same rolls told apart more finely, all equally likely: too many to value every item by, or to keep. */
  fine: () => readonly Roll[];
  /** The damage mods that tell this combination from the item's others, each by the modifiers it may be. */
  told: ReadonlyArray<readonly string[]>;
}

export interface RollBook {
  /** What decides the damage rolls: items with equal keys have equal `rolls`. */
  damageKey: (s: EngineState) => string;
  rolls: (s: EngineState) => TierRolls[];
  /** No mod has both damage and a side price, so the two are independent. */
  sides: (s: EngineState) => ItemSides[];
}

interface Slot {
  tiers: Tier[];
  locked: boolean;
  /** The same for slots with the same tiers, whatever their class and flags. */
  name: string;
}

const damageCombos = (slots: readonly Slot[]): ItemTiers[] => slots.reduce<ItemTiers[]>(
  (acc, { tiers, locked }) => acc.flatMap((x) => tiers.map(({ p, damage, modIds }) => ({
    p: x.p * p,
    told: tiers.length > 1 && damage ? [...x.told, modIds] : x.told,
    locked: locked && damage ? [...x.locked, damage] : x.locked,
    loose: !locked && damage ? [...x.loose, damage] : x.loose,
  }))),
  [{ p: 1, locked: [], loose: [], told: [] }],
);

function sideCombos(slots: readonly Slot[]): ItemSides[] {
  let byKey = new Map<string, ItemSides>([["", { p: 1, sides: [] }]]);
  for (const { tiers } of slots) {
    const next = new Map<string, ItemSides>();
    for (const x of byKey.values()) for (const t of tiers) {
      const sides = t.side == null || x.sides.includes(t.side) ? x.sides : [...x.sides, t.side].sort();
      const key = sides.join();
      next.set(key, { sides, p: (next.get(key)?.p ?? 0) + x.p * t.p });
    }
    byKey = next;
  }
  return [...byKey.values()];
}

export function rollBook(cat: CraftCatalog, t: CompiledTarget, sideOf: SideOf): RollBook {
  const perSlot = new Map<string, Slot>();
  const names = new Map<string, string>();
  const slotOf = (token: string): Slot | null => {
    const known = perSlot.get(token);
    if (known) return known;
    const i = slotInfo(token);
    if (i.kind !== "mod") return null;
    const tiers = classTiers(cat, t, sideOf, i.classId, i.crafted ? "crafted" : i.desecrated ? "desecrated" : "plain");
    const content = JSON.stringify([i.locked && tiers.some((x) => x.damage), tiers]);
    const name = names.get(content) ?? `t${names.size}`;
    names.set(content, name);
    const made = { tiers, locked: i.locked, name };
    perSlot.set(token, made);
    return made;
  };
  const slots = (s: EngineState): Slot[] => allSlots(s).flatMap((token) => slotOf(token) ?? []);
  const damaging = (s: EngineState): Slot[] => slots(s).filter((x) => x.tiers.some((y) => y.damage)).sort((a, b) => (a.name < b.name ? -1 : 1));
  return {
    damageKey: (s) => damaging(s).map((x) => x.name).join(),
    rolls: (s) => damageCombos(damaging(s)).flatMap((x) => {
      const loose = rollsOf(x.loose);
      const fine = (): readonly Roll[] => rollsOf(x.loose, FINE_NODES);
      return rollsOf(x.locked).map((fixed) => ({ p: x.p * fixed.p, fixed, loose, fine, told: x.told }));
    }),
    sides: (s) => sideCombos(slots(s).filter((x) => x.tiers.some((y) => y.side))),
  };
}
