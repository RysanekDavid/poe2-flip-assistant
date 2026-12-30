import type { TargetSpecInput } from "../engine/target";

const PHYSICAL = ["LocalPhysicalDamagePercent"];
const FLAT = ["LocalPhysicalDamage"];
const HYBRID = ["LocalIncreasedPhysicalDamagePercentAndAccuracyRating"];

/**
 * The prefixes behind physical DPS, the same families and modifier levels on every martial weapon.
 * Bands follow the % physical steps bases are searched by. Flat and hybrid are one class each: the
 * value of an item still counts every tier with its own chance, but the plan does not tell a good tier
 * from a poor one, so it never replaces one flat mod by a better one. `withTopTiers` tells them apart,
 * for two thirds more items and 1.7 times the planning time. Plans that lean on Perfect orbs need it: those
 * roll the best tiers far more often than a class average says.
 */
export const PHYSICAL_PREFIXES: TargetSpecInput["classes"] = [
  { id: "pp1", label: "170-179% Physical Damage", role: "key", side: "prefix", families: PHYSICAL, minLevel: 82 },
  { id: "pp2", label: "155-169% Physical Damage", role: "key", side: "prefix", families: PHYSICAL, minLevel: 75, maxLevel: 81 },
  { id: "pp3", label: "135-154% Physical Damage", role: "key", side: "prefix", families: PHYSICAL, minLevel: 60, maxLevel: 74 },
  { id: "pp4", label: "110-134% Physical Damage", role: "key", side: "prefix", families: PHYSICAL, minLevel: 46, maxLevel: 59 },
  { id: "fp", label: "flat Physical Damage, third tier or better", role: "accepted", side: "prefix", families: FLAT, minLevel: 60 },
  { id: "hy", label: "hybrid Physical Damage and Accuracy, 45%+", role: "accepted", side: "prefix", families: HYBRID, minLevel: 54 },
];

/** Flat and hybrid physical with their best tier as a class of its own ("fp1", "hy1"). */
const BEST: Readonly<Record<string, { minLevel: number; label: string; rest: string }>> = {
  fp: { minLevel: 75, label: "flat Physical Damage, best tier", rest: "flat Physical Damage, second or third tier" },
  hy: { minLevel: 81, label: "hybrid Physical Damage and Accuracy, best tier", rest: "hybrid Physical Damage and Accuracy, 45%+ below the best tier" },
};

export function withTopTiers<S extends Pick<TargetSpecInput, "classes" | "results">>(spec: S): S {
  const either = (id: string): string[] => (BEST[id] ? [`${id}1`, id] : [id]);
  return {
    ...spec,
    classes: spec.classes.flatMap((c) => {
      const best = BEST[c.id];
      return best ? [{ ...c, id: `${c.id}1`, label: best.label, minLevel: best.minLevel }, { ...c, label: best.rest, maxLevel: best.minLevel - 1 }] : [c];
    }),
    results: spec.results.map((r) => ({ ...r, needs: r.needs.map((n) => ({ ...n, anyOf: n.anyOf.flatMap(either) })) })),
  };
}
