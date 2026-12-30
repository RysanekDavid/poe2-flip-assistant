import { comboFor, type AffixSide, type CraftCatalog } from "../../../tools/craftmoves/catalog";
import { alloysFor } from "../../../tools/planner/alloyOutcomes";
import { essencesFor } from "../../../tools/planner/essenceOutcomes";
import type { ClassWeights } from "../weights";
import type { PoolData, PoolFamily, RealWrite } from "./item";

/**
 * What a real item of one base and level can roll, read from the catalog and the weight table. The
 * solver's own reading (compile.ts) is not used: an error there has to show up as a disagreement.
 */

export interface RealBase {
  itemClass: string;
  base: string;
  ilvl: number;
}

const LICHES = ["amanamu", "kurgal", "ulaman"];

export function realPool(cat: CraftCatalog, weights: ClassWeights, { itemClass, base, ilvl }: RealBase): PoolData {
  const combo = comboFor(cat, itemClass, base);
  if (!combo) throw new Error(`simulator: ${base} is not in the craft catalog`);
  const familyOf = (side: AffixSide | null, ids: readonly string[], weightOf: (id: string) => number): PoolFamily[] => {
    const tiers = ids.map((modId) => ({ modId, level: cat.mods[modId]!.level })).filter((t) => t.level <= ilvl).sort((a, b) => a.level - b.level);
    const first = tiers[0] && cat.mods[tiers[0].modId]!;
    if (!first) return [];
    const lich = side ? null : LICHES.find((l) => first.tags.includes(`${l}_mod`));
    if (lich === undefined) throw new Error(`simulator: ${tiers[0]!.modId} belongs to no lich`);
    return [{ side: first.side, groups: first.groups, lich, tiers: tiers.map((t) => ({ ...t, weight: weightOf(t.modId) })) }];
  };
  const spawn = (id: string): number => {
    const weight = weights.weightOf(id);
    if (weight == null) throw new Error(`simulator: no weight for ${id}`);
    return weight;
  };
  const rolled = (["prefix", "suffix"] as const).flatMap((side) => Object.values(combo[side]).flatMap((tiers) => familyOf(side, Object.keys(tiers), spawn)));
  // lich mods have no weights: each of a side is as likely as the next
  return { cat, families: [...rolled, ...Object.values(combo.desecrated).flatMap((tiers) => familyOf(null, Object.keys(tiers), () => 1))] };
}

/** Essences whose mod on an item the plans know: the rest are never used. */
const KNOWN = ["greater", "perfect", "alloy"];

/** What essences and alloys write on this item. */
export const realWrites = (cat: CraftCatalog, { itemClass, ilvl }: RealBase): RealWrite[] =>
  [...essencesFor(itemClass), ...alloysFor(itemClass)].flatMap(({ essenceId, modId, tier }): RealWrite[] => {
    const m = cat.mods[modId];
    return m && KNOWN.includes(tier) && m.level <= ilvl ? [{ itemId: essenceId, modId, side: m.side, level: m.level, groups: m.groups }] : [];
  });
