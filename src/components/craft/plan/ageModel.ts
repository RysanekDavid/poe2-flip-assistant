import type { PlanDocument } from "../../../core/craft/engine/planDocument";
import { hoursText, maxPriceAgeMs, type PriceGroup } from "../../../core/craft/pricing/freshness";
import { singular } from "../../ui/item/itemNoun";

/** How old the plan's prices are by now, against the age the price service still accepts. */

export interface GroupAge {
  group: PriceGroup;
  label: string;
  /** Age of the oldest price of the group. */
  ageMs: number;
  limitMs: number;
}

export interface PlanAge {
  groups: GroupAge[];
  /** At least one group is past its limit. */
  stale: boolean;
  /** For the badge: the oldest price of all. */
  oldestMs: number;
}

const groupLabel = (group: PriceGroup, itemClass: string): string => (group === "material" ? "Currency prices" : `${singular(itemClass)} prices`);

function oldestOf(times: ReadonlyArray<string | null>, fallback: string, nowMs: number): number {
  const known = times.filter((t): t is string => t !== null).map((t) => Date.parse(t));
  // a plan whose prices are all assumed has no market time: it is as old as the document
  return Math.max(0, nowMs - (known.length > 0 ? Math.min(...known) : Date.parse(fallback)));
}

export function planAge(doc: PlanDocument, nowMs: number, leagueStartMs: number | null): PlanAge {
  const times: Record<PriceGroup, Array<string | null>> = {
    material: doc.prices.materials.map((m) => m.capturedAt),
    gear: [...doc.starts.map((s) => s.price.capturedAt), ...doc.prices.sales.map((s) => s.capturedAt)],
  };
  const groups = (["material", "gear"] as const).map((group) => ({
    group,
    label: groupLabel(group, doc.itemClass),
    ageMs: oldestOf(times[group], doc.createdAt, nowMs),
    limitMs: maxPriceAgeMs(group, nowMs, leagueStartMs),
  }));
  return { groups, stale: groups.some((g) => g.ageMs > g.limitMs), oldestMs: Math.max(...groups.map((g) => g.ageMs)) };
}

/** "3.5 h", or whole days once hours stop meaning anything. */
export const ageText = (ms: number): string => (ms >= 48 * 3_600_000 ? `${Math.floor(ms / 86_400_000)} days` : hoursText(ms));
