import type { AffixSide } from "../../tools/craftmoves/catalog";
import { isWanted, type CompiledTarget, type Family, type ModClass } from "./compile";
import { EXTRA_LICH_CHANCE, LICH_MIN_ILVL, REVEAL_OPTIONS, type RuleOptions } from "./ruleOptions";
import { allSlots, sidesId, slotInfo } from "./state";
import type { EngineState, Lich } from "./types";

/**
 * What a random add can land, given what is already on the item. Mod-group exclusion is exact for
 * every class whose family is known. An aggregate class ("an unwanted suffix") hides WHICH family
 * landed, so its families are thinned by the chance that they are the ones already there.
 */

export interface Draw {
  classId: string;
  side: AffixSide;
  p: number;
}

export interface Offer {
  /** Class of each option bit, those to take first of equals in front. */
  classes: readonly string[];
  sets: ReadonlyArray<{ mask: number; p: number }>;
}

export interface Pool {
  draw: (s: EngineState, sides: readonly AffixSide[], floor: number) => readonly Draw[];
  offer: (s: EngineState, side: AffixSide, floor: number, lich: Lich | null, canBeLich: boolean) => Offer;
  /** Could a mod of these groups already be on the item? Conservative for aggregate classes. */
  mayConflict: (s: EngineState, groups: readonly string[]) => boolean;
  /** The chance that a lich still has a mod of a role worth having on that side. */
  lichHasWanted: (s: EngineState, side: AffixSide, lich: Lich) => boolean;
}

interface Member {
  groups: readonly string[];
  weight: number;
}

const overlaps = (a: readonly string[], b: readonly string[]): boolean => a.some((g) => b.includes(g));

type Origin = "plain" | "desecrated" | "crafted";

/** The families a slot of this class and origin may stand for, with their relative chance. */
function membersOf(t: CompiledTarget, classId: string, origin: Origin): Member[] {
  if (origin === "crafted") return t.writes.filter((w) => w.classId === classId).map((w) => ({ groups: w.groups, weight: 1 }));
  const share = (f: Family): number => f.tiers.filter((x) => x.classId === classId).reduce((n, x) => n + x.weight, 0);
  const pick = (lich: boolean): Member[] => {
    const own = t.families.filter((f) => (f.lich != null) === lich).map((f) => ({ groups: f.groups, weight: share(f) })).filter((m) => m.weight > 0);
    const total = own.reduce((n, m) => n + m.weight, 0);
    return own.map((m) => ({ ...m, weight: m.weight / total }));
  };
  return origin === "plain" ? pick(false) : [...pick(false), ...pick(true)];
}

/** For every family: the chance that none of `count` mods drawn from `members` shares a group with it. */
function survivalOf(t: CompiledTarget, members: readonly Member[], count: number): Float64Array {
  const out = new Float64Array(t.families.length);
  const walk = (chosen: Member[], p: number): void => {
    const left = chosen.length < count ? members.filter((m) => !chosen.some((c) => overlaps(c.groups, m.groups))) : [];
    const total = left.reduce((n, m) => n + m.weight, 0);
    if (total === 0) {
      t.families.forEach((f, i) => {
        if (!chosen.some((c) => overlaps(c.groups, f.groups))) out[i] = out[i]! + p;
      });
      return;
    }
    for (const m of left) walk([...chosen, m], (p * m.weight) / total);
  };
  walk([], 1);
  return out;
}

/** Tiers left by a floor. Soft: it never removes a whole family (item keyword text). */
function flooredTiers(f: Family, floor: number, rules: RuleOptions): readonly Family["tiers"][number][] {
  const kept = f.tiers.filter((t) => t.level >= floor);
  if (kept.length > 0) return kept;
  return rules.softFloor === "all-tiers" ? f.tiers : f.tiers.slice(-1);
}

interface FamilyRoll {
  weight: number;
  classes: ReadonlyArray<{ classId: string; share: number }>;
}

function rollOf(f: Family, floor: number, rules: RuleOptions): FamilyRoll {
  const byClass = new Map<string, number>();
  for (const t of flooredTiers(f, floor, rules)) byClass.set(t.classId, (byClass.get(t.classId) ?? 0) + t.weight);
  const weight = [...byClass.values()].reduce((a, b) => a + b, 0);
  return { weight, classes: [...byClass].map(([classId, w]) => ({ classId, share: w / weight })) };
}

const cached = <K, T>(store: Map<K, T>, key: K, make: () => T): T => {
  const hit = store.get(key);
  if (hit !== undefined) return hit;
  const value = make();
  store.set(key, value);
  return value;
};

/** Slots grouped by (class, origin) with their count: all that exclusion depends on. */
function presence(s: EngineState): Array<[string, Origin, number]> {
  const counts = new Map<string, number>();
  for (const token of allSlots(s)) {
    const i = slotInfo(token);
    if (i.kind !== "mod") continue;
    const key = `${i.classId}:${i.crafted ? "crafted" : i.desecrated ? "desecrated" : "plain"}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, n]) => {
    const [classId, origin] = k.split(":") as [string, Origin];
    return [classId, origin, n];
  });
}

/** One reveal, enumerated option by option without repeating a family. */
function offerSets(lich: readonly OfferFamily[], ordinary: readonly OfferFamily[], first: readonly OfferFamily[], lichOnly: boolean, bits: number): Float64Array {
  const acc = new Float64Array(1 << bits);
  const total = (list: readonly OfferFamily[], used: readonly OfferFamily[]): number => list.reduce((n, f) => (used.includes(f) ? n : n + f.weight), 0);
  const step = (used: OfferFamily[], mask: number, p: number): void => {
    if (used.length === REVEAL_OPTIONS) {
      acc[mask] = acc[mask]! + p;
      return;
    }
    const guaranteed = used.length === 0 || lichOnly ? first : lich;
    const lichTotal = total(guaranteed, used);
    const ordTotal = total(ordinary, used);
    if (lichTotal + ordTotal === 0) {
      acc[mask] = acc[mask]! + p;
      return;
    }
    const lichShare = ordTotal === 0 || (lichTotal > 0 && (used.length === 0 || lichOnly)) ? 1 : lichTotal > 0 ? EXTRA_LICH_CHANCE : 0;
    const from = (list: readonly OfferFamily[], share: number, sum: number): void => {
      if (share === 0) return;
      for (const f of list) {
        if (used.includes(f) || f.weight === 0) continue;
        for (const c of f.classes) step([...used, f], mask | (1 << c.bit), p * share * (f.weight / sum) * c.share);
      }
    };
    from(guaranteed, lichShare, lichTotal);
    from(ordinary, 1 - lichShare, ordTotal);
  };
  step([], 0, 1);
  return acc;
}

interface OfferFamily {
  weight: number;
  classes: ReadonlyArray<{ bit: number; share: number }>;
}

/** What exclusion leaves of the pool, shared by all items that exclude the same things. */
interface Survivors {
  share: (family: number) => number;
  draws: Map<string, readonly Draw[]>;
  offers: Map<string, Offer>;
}

/** Weight and class split of family `i` under a floor. */
type Roller = (i: number, floor: number) => FamilyRoll;
type Share = Survivors["share"];

function drawOver(t: CompiledTarget, sides: readonly AffixSide[], floor: number, roll: Roller, share: Share): Draw[] {
  const byClass = new Map<string, Draw>();
  let total = 0;
  t.families.forEach((f, i) => {
    if (f.lich != null || !sides.includes(f.side)) return;
    const r = roll(i, floor);
    const w = r.weight * share(i);
    total += w;
    for (const c of r.classes) {
      const d = byClass.get(c.classId) ?? { classId: c.classId, side: f.side, p: 0 };
      byClass.set(c.classId, { ...d, p: d.p + w * c.share });
    }
  });
  return [...byClass.values()].filter((d) => d.p > 0).map((d) => ({ ...d, p: d.p / total }));
}

/** Options worth the same are taken in this order: a wanted mod, any unwanted one, one that keeps a wanted mod out. */
function offerOrder(t: CompiledTarget): string[] {
  const place = (c: ModClass): number => (isWanted(c) ? 0 : c.role === "blocker" ? 3 : c.lich ? 2 : 1);
  return [...t.classes.values()].sort((a, b) => place(a) - place(b)).map((c) => c.id);
}

interface OfferQuery {
  side: AffixSide;
  floor: number;
  lich: Lich | null;
  lichPossible: boolean;
  allNamed: boolean;
}

function offerOver(t: CompiledTarget, order: readonly string[], q: OfferQuery, roll: Roller, share: Share): Offer {
  const rolls = t.families.flatMap((f, i) => (f.side === q.side && share(i) > 0 && (f.lich == null || q.lichPossible) ? [{ f, alive: share(i), r: roll(i, f.lich ? 0 : q.floor) }] : []));
  const met = new Set(rolls.flatMap(({ r }) => r.classes.map((c) => c.classId)));
  const classes = order.filter((id) => met.has(id));
  const lichFams: Array<OfferFamily & { lich: Lich }> = [];
  const ordinary: OfferFamily[] = [];
  for (const { f, alive, r } of rolls) {
    const entry = { weight: r.weight * alive, classes: r.classes.map((c) => ({ bit: classes.indexOf(c.classId), share: c.share })) };
    if (f.lich == null) ordinary.push(entry);
    else lichFams.push({ ...entry, lich: f.lich });
  }
  const named = q.lich ? lichFams.filter((f) => f.lich === q.lich) : lichFams;
  const acc = offerSets(lichFams, ordinary, named.length > 0 ? named : lichFams, q.allNamed, classes.length);
  return { classes, sets: [...acc].flatMap((p, mask) => (p > 0 ? [{ mask, p }] : [])) };
}

export function createPool(t: CompiledTarget, rules: RuleOptions): Pool {
  const survivals = new Map<string, Float64Array>();
  const byPresence = new Map<string, Survivors>();
  const rolls = new Map<string, FamilyRoll>();
  const order = offerOrder(t);
  const roll: Roller = (i, floor) => cached(rolls, `${i}|${floor}`, () => rollOf(t.families[i]!, floor, rules));

  const bySides = new Map<number, Survivors>();
  const surviving = (s: EngineState): Survivors => cached(bySides, sidesId(s), () => {
    const present = presence(s);
    return cached(byPresence, present.map((x) => x.join(".")).join(","), () => survivorsOf(present));
  });
  const survivorsOf = (present: ReturnType<typeof presence>): Survivors => {
    const factors = present.map(([c, o, n]) => cached(survivals, `${c}|${o}|${n}`, () => survivalOf(t, membersOf(t, c, o), n)));
    return { share: (i) => factors.reduce((p, f) => p * f[i]!, 1), draws: new Map(), offers: new Map() };
  };

  const draw: Pool["draw"] = (s, sides, floor) => {
    const alive = surviving(s);
    return cached(alive.draws, `${sides.join("+")}|${floor}`, () => drawOver(t, sides, floor, roll, alive.share));
  };
  const offer: Pool["offer"] = (s, side, floor, lich, canBeLich) => {
    const alive = surviving(s);
    const query = { side, floor, lich, lichPossible: canBeLich && t.spec.ilvl >= LICH_MIN_ILVL, allNamed: lich != null && rules.lichOptions === 3 };
    return cached(alive.offers, `${side}|${floor}|${lich ?? "-"}|${canBeLich}`, () => offerOver(t, order, query, roll, alive.share));
  };

  const conflicts = new Map<string, boolean>();
  const mayConflict: Pool["mayConflict"] = (s, groups) =>
    presence(s).some(([c, o]) => cached(conflicts, `${c}|${o}|${groups.join(",")}`, () => membersOf(t, c, o).some((m) => overlaps(m.groups, groups))));
  const lichHasWanted: Pool["lichHasWanted"] = (s, side, lich) => {
    const alive = surviving(s);
    return t.families.some((f, i) => f.lich === lich && f.side === side && alive.share(i) > 0 && f.tiers.some((x) => isWanted(t.classes.get(x.classId)!)));
  };
  return { draw, offer, mayConflict, lichHasWanted };
}
