import { createHash } from "node:crypto";
import { buildTradeQuery, type StatFilter, type TradeQuery } from "../../../lib/tradeLink";
import type { PriceUse } from "./estimate";

/**
 * What to price: a trade search plus what the answer is for. The same item can be priced both
 * ways: `buy` is what a base costs, `sell` what it brings when sold on as it is.
 */
export interface PriceSpec {
  use: PriceUse;
  query: TradeQuery;
}

/**
 * Trade stat ids of weapon mods, as the site answered them on 2026-12-29. The site files one mod
 * under a separate id per origin, and an `explicit` filter does not find a desecrated or crafted
 * one. Attack speed on a bow often comes from a bone, so a side mod is searched under every origin
 * it comes from (see SideMod).
 */
export const WEAPON_STATS = {
  physicalPct: "explicit.stat_1509134228",
  attackSpeed: ["explicit.stat_210067635", "desecrated.stat_210067635"],
  attackLevels: ["crafted.stat_3035140377"],
  projectileLevels: ["explicit.stat_1202301673"],
  critDamage: ["explicit.stat_2694482655"],
} as const;

/** A mod the item must have, from any of the listed origins, at `min` or better. */
export interface SideMod {
  ids: readonly string[];
  min: number;
}

/** The seller state every craft price shares: instant buyout, not mirrored, not corrupted. */
const CRAFTABLE = { instantBuyout: true, mirrored: false, corrupted: false } as const;

export interface BaseSpec {
  baseType: string;
  rarity: "normal" | "magic" | "rare";
  ilvlMin: number;
  /** The mods that make the base worth buying, at the lowest roll the plan accepts. */
  stats?: readonly StatFilter[];
}

/** A base to craft on, by exact base type: a buyer of a base needs that one, not its class. */
export function baseSpec(b: BaseSpec, use: PriceUse = "buy"): PriceSpec {
  const stats = b.stats != null && b.stats.length > 0 ? { stats: [...b.stats] } : {};
  return { use, query: { ...CRAFTABLE, type: b.baseType, rarity: b.rarity, ilvlMin: b.ilvlMin, ...stats } };
}

export interface FinishedWeaponSpec {
  /** trade2 category, e.g. "weapon.bow": buyers of a finished weapon filter on DPS, not on its base. */
  category: string;
  pdpsMin: number;
  /** Side mods the item must have as well. */
  sideMods?: readonly SideMod[];
}

/** A finished or half-made rare weapon, searched the way buyers search: by physical DPS. */
export function finishedWeaponSpec(w: FinishedWeaponSpec, use: PriceUse = "sell"): PriceSpec {
  const sideMods = [...(w.sideMods ?? [])].sort((a, b) => (a.ids.join() < b.ids.join() ? -1 : 1));
  const anyOf = sideMods.map(({ ids, min }) => ({ min: 1, filters: ids.map((id) => ({ id, min })) }));
  return { use, query: { ...CRAFTABLE, category: w.category, rarity: "rare", pdpsMin: w.pdpsMin, ...(anyOf.length > 0 ? { anyOf } : {}) } };
}

/** JSON with sorted object keys, so two specs that mean the same search share one key. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v == null || typeof v !== "object") return JSON.stringify(v);
  const entries = Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(",")}}`;
}

/** Storage key of a spec: its use and a hash of the exact search sent. The league is not part of it. */
export function specKey(spec: PriceSpec): string {
  const stats = [...(spec.query.stats ?? [])].sort((a, b) => (a.id < b.id ? -1 : 1));
  const sent = buildTradeQuery({ ...spec.query, ...(stats.length > 0 ? { stats } : {}) });
  return `${spec.use}:${createHash("sha256").update(canonical(sent)).digest("hex").slice(0, 24)}`;
}
