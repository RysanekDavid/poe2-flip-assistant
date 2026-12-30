import { isWanted, type CompiledTarget, type Tier } from "../compile";
import { HIDDEN_MOD_LEVEL } from "../ruleOptions";
import { removable, removeSlot, sidesId, slotInfo } from "../state";
import type { AffixSide, EngineState } from "../types";
import type { Outcome } from "./kit";

/**
 * Omen of Whittling: Chaos takes the mod with the lowest MODIFIER LEVEL (KB §4); a tie is an even
 * pick. A class covers several levels, so each slot gets the level spread of its class and the
 * chance of being the lowest follows from comparing the spreads.
 */

type Spread = ReadonlyArray<{ level: number; p: number }>;

/**
 * Unwanted mods are taken to come from Perfect orbs. An item does not remember how each one got there,
 * and the higher they are, the more often Whittling takes a wanted mod instead. Taking Greater orbs for
 * granted (35) made plans that whittle after a Perfect Exalted Orb look 4 div a use better than they
 * play out; this way round a plan can only be too careful.
 */
const HIGHEST_FLOOR = 50;

const aboveFloor = (tiers: readonly Tier[]): readonly Tier[] => {
  const high = tiers.filter((x) => x.level >= HIGHEST_FLOOR);
  return high.length > 0 ? high : tiers.slice(-1);
};

const spreads = new WeakMap<CompiledTarget, Map<string, Spread>>();

function classSpread(t: CompiledTarget, classId: string, crafted: boolean): Spread {
  const own = crafted
    ? t.writes.filter((w) => w.classId === classId).map((w) => ({ level: w.level, weight: 1 }))
    : t.families.flatMap((f) => (isWanted(t.classes.get(classId)!) ? f.tiers : aboveFloor(f.tiers))).filter((x) => x.classId === classId);
  const total = own.reduce((n, x) => n + x.weight, 0);
  const byLevel = new Map<number, number>();
  for (const x of own) byLevel.set(x.level, (byLevel.get(x.level) ?? 0) + x.weight / total);
  return [...byLevel].map(([level, p]) => ({ level, p }));
}

function spreadOf(t: CompiledTarget, token: string): Spread {
  const i = slotInfo(token);
  if (i.kind !== "mod") return [{ level: HIDDEN_MOD_LEVEL, p: 1 }];
  const store = spreads.get(t) ?? new Map<string, Spread>();
  spreads.set(t, store);
  const key = `${i.classId}|${i.crafted}`;
  const hit = store.get(key) ?? classSpread(t, i.classId, i.crafted);
  store.set(key, hit);
  return hit;
}

/** For each level of one spread: the chance that another one sits above it, or right on it. */
interface Rival {
  above: Float64Array;
  equal: Float64Array;
}
const rivals = new WeakMap<Spread, Map<Spread, Rival>>();

function rivalOf(own: Spread, other: Spread): Rival {
  const store = rivals.get(own) ?? new Map<Spread, Rival>();
  rivals.set(own, store);
  const sum = (keep: (level: number, at: number) => boolean): Float64Array => Float64Array.from(own, ({ level }) => other.reduce((n, x) => (keep(x.level, level) ? n + x.p : n), 0));
  const hit = store.get(other) ?? { above: sum((l, at) => l > at), equal: sum((l, at) => l === at) };
  store.set(other, hit);
  return hit;
}

/** P(slot i is removed) for independent level spreads, ties shared evenly. */
export function lowestChances(list: readonly Spread[]): number[] {
  return list.map((own, i) => {
    const others = list.flatMap((other, j) => (j === i ? [] : [rivalOf(own, other)]));
    let chance = 0;
    for (let l = 0; l < own.length; l++) {
      // ties[k] = chance that exactly k others sit on this very level and none below it
      const ties = [1];
      for (const { above, equal } of others) {
        ties.push(0);
        for (let k = ties.length - 1; k >= 0; k--) ties[k] = ties[k]! * above[l]! + (k > 0 ? ties[k - 1]! * equal[l]! : 0);
      }
      for (let k = 0; k < ties.length; k++) chance += (own[l]!.p * ties[k]!) / (k + 1);
    }
    return chance;
  });
}

const pickCache = new WeakMap<CompiledTarget, Map<string, number[]>>();

/** `side`: with an Erasure omen beside it, which limits what the orb may remove to one side. */
export function lowestLevelPick(t: CompiledTarget, s: EngineState, side?: AffixSide): Outcome[] {
  const refs = removable(s, side);
  const store = pickCache.get(t) ?? new Map<string, number[]>();
  pickCache.set(t, store);
  const key = `${sidesId(s)}|${side ?? ""}`;
  const chances = store.get(key) ?? lowestChances(refs.map((r) => spreadOf(t, r.token)));
  store.set(key, chances);
  return refs.flatMap((r, i) => (chances[i]! > 0 ? [{ p: chances[i]!, state: removeSlot(s, r) }] : []));
}
