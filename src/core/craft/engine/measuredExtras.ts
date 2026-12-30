import { comboFor, type AffixSide, type CraftCatalog } from "../../tools/craftmoves/catalog";
import type { CompiledTarget } from "./compile";
import { GoalSchema, modsOfWish, USUAL_TIER, type CraftGoal, type CraftGoalInput, type Extra } from "./goal";
import { modName } from "./modText";
import { finishedBy, type ItemWorth, type Worlds } from "./plan";
import type { Valuer } from "./prices";
import { makeState } from "./state";
import type { TargetSpec } from "./target";
import type { EngineState } from "./types";

/**
 * Better tiers and welcome mods nobody typed a worth for, where measured asks tell it: a weapon is asked
 * at more the more damage it does, whatever mod the damage comes from. The mods become kinds of their
 * own, so the search can aim for them, and the whole finished item is then priced instead of each mod.
 */

/** What measured asks say a modifier changes on an item of this goal. */
export type PricedBy = (modId: string) => "damage" | "side" | null;

const isSame = (a: ReadonlySet<string>, ids: readonly string[]): boolean => ids.some((id) => a.has(id));

/** Tiers worth telling apart: the best one, which strong orbs roll far more often, and the usual good ones. */
function bandsOf(tiers: readonly string[], text: string, apart: boolean): Array<{ label: string; ids: readonly string[] }> {
  const good = tiers.slice(0, USUAL_TIER);
  if (!apart || good.length < 2) return [{ label: `${text}, third tier or better`, ids: good }];
  return [{ label: `${text}, best tier`, ids: good.slice(0, 1) }, { label: `${text}, second or third tier`, ids: good.slice(1) }];
}

const extraOf = (side: AffixSide, label: string, ids: readonly string[]): Extra => ({ side, label, anyOf: ids.map((modId) => ({ modId })), worth: null, measured: true, from: "measured asks" });

/** Every kind of damage orbs can add beside the wishes, and the best tier of each wished kind. */
function damageExtras(cat: CraftCatalog, g: CraftGoal, wished: ReadonlySet<string>, by: PricedBy, apart: boolean): Extra[] {
  const combo = comboFor(cat, g.itemClass, g.base)!;
  return (["prefix", "suffix"] as const).flatMap((side) => Object.values(combo[side]).flatMap((pool): Extra[] => {
    const tiers = Object.keys(pool).filter((id) => by(id) === "damage" && cat.mods[id]!.level <= g.ilvl).sort((a, b) => cat.mods[b]!.level - cat.mods[a]!.level);
    if (tiers.length === 0) return [];
    const mine = tiers.filter((id) => wished.has(id));
    if (mine.length === 0) return bandsOf(tiers, modName(cat.mods[tiers[0]!]!.text), apart).map((b) => extraOf(side, b.label, b.ids));
    return apart && mine.length > 1 ? [extraOf(side, "best tier", mine.slice(0, 1))] : [];
  }));
}

/**
 * The goal with every mod in it that measured asks put a worth on. `apart`: the best tiers on their own.
 * Null where the player typed a worth for such a mod: then that is what counts.
 */
export function withMeasuredExtras(cat: CraftCatalog, input: CraftGoalInput, by: PricedBy, apart: boolean): CraftGoalInput | null {
  const g = GoalSchema.parse(input);
  const listed = g.extras.map((x) => ({ x, ids: modsOfWish(cat, g, x) }));
  if (listed.some(({ x, ids }) => x.worth != null && ids.some((id) => by(id) != null))) return null;
  const wished = new Set(g.wanted.flatMap((w) => modsOfWish(cat, g, w)));
  const damage = damageExtras(cat, g, wished, by, apart);
  const counted = new Set(damage.flatMap((x) => x.anyOf.map((o) => o.modId!)));
  const rest = listed.flatMap(({ x, ids }): Extra[] => {
    if (x.worth != null || ids.every((id) => by(id) == null)) return [x];
    // a kind of damage is in the list already, all its good tiers
    return isSame(counted, ids) ? [] : [{ ...x, measured: true, from: "measured asks" }];
  });
  return { ...input, extras: [...rest, ...damage] };
}

/** How a mod of this class sits on an item: rolled where orbs can, else crafted, else from a bone. */
function tokenOf(t: CompiledTarget, classId: string): string {
  if (t.families.some((f) => f.lich == null && f.tiers.some((x) => x.classId === classId))) return classId;
  return t.writes.some((w) => w.classId === classId) ? `${classId}:c` : `${classId}:d`;
}

/** Can the goal at its very best reach what somebody measured? If not, more damage has no known price. */
export function reachesPrice(t: CompiledTarget, valueOf: Valuer): boolean {
  const slots = { prefix: 3, suffix: 3 } as const;
  const worthOf = (s: EngineState): number => valueOf(s).value ?? 0;
  const with_ = (have: readonly string[]): EngineState => {
    const on = (side: AffixSide): string[] => have.filter((id) => t.classes.get(id)!.side === side).map((id) => tokenOf(t, id));
    return makeState({ rarity: "R", prefix: on("prefix"), suffix: on("suffix") });
  };
  return t.spec.results.filter((r) => r.full || r.acceptable).some((r) => {
    let have = r.needs.flatMap((n) => n.anyOf.slice(0, n.count));
    const free = (id: string): boolean => have.filter((x) => t.classes.get(x)!.side === t.classes.get(id)!.side).length < slots[t.classes.get(id)!.side];
    for (const n of r.needs) for (const id of n.anyOf) {
      const other = have.map((x) => (n.anyOf.includes(x) && n.count === 1 ? id : x));
      if (worthOf(with_(other)) > worthOf(with_(have))) have = other;
    }
    for (const c of t.spec.classes) if (!r.needs.some((n) => n.anyOf.includes(c.id)) && free(c.id) && worthOf(with_([...have, c.id])) >= worthOf(with_(have))) have = [...have, c.id];
    return worthOf(with_(have)) > 0;
  });
}

/**
 * The plainest finished item: what others are worth is counted from here, and an unknown part of it at the most it
 * can be. Null when a finished item may be worth anything: holding out for another one could then be a loss.
 */
export function worthOver(spec: TargetSpec, worlds: Worlds, of: ItemWorth["of"]): number | null {
  let least = Infinity;
  for (const { ctx: { target }, graph } of worlds.values()) {
    const [done, valueOf] = [finishedBy({ spec }, target), of(target)];
    for (const s of graph.states) {
      if (!done(s)) continue;
      const { value, atMost, unknownShare = 0 } = valueOf(s);
      const most = atMost ?? (unknownShare > 0 ? null : value);
      if (most == null) return null;
      least = Math.min(least, most);
    }
  }
  return Number.isFinite(least) ? least : null;
}
