import { sitePhysicalDps, type WeaponBase } from "../../pricing/weaponDps";
import type { CraftCatalog } from "../../../tools/craftmoves/catalog";
import type { CompiledTarget } from "../compile";
import type { World } from "../plan";
import { resultsOf } from "../prices";
import type { RestartSolution } from "../restart";
import { optionOrder } from "../solve";
import { makeState, stateId, stateKey } from "../state";
import type { EngineState } from "../types";
import type { RuleOptions } from "../ruleOptions";
import type { Item } from "./item";
import { realPool, realWrites } from "./pool";
import type { ItemView, PlanView, SimulatorInput } from "./run";

/** Joins a solved plan to the simulator: look-ups of what the plan says, nothing about outcomes. */

const stateOf = (v: ItemView): EngineState => makeState({ ...v });

/** `sellsMiss`: own use, whether a given-up item is sold on; the plan itself only does that with an owned one. */
export function planView(world: World, sol: RestartSolution, sellsMiss: (s: EngineState) => boolean = () => false): PlanView {
  const at = (v: ItemView): number => {
    const s = stateOf(v);
    const i = world.graph.index.get(stateId(s));
    if (i === undefined) throw new Error(`simulator: reached ${stateKey(s)}, which the engine thinks impossible`);
    return i;
  };
  return {
    decide: (v) => {
      const i = at(v);
      const a = sol.policy[i]!;
      const exit = sol.exits[i]!;
      if (a < 0) return { act: null, exit: exit.kind, sold: exit.kind === "new-base" && (exit.value > sol.restart || sellsMiss(world.graph.states[i]!)) };
      const e = world.graph.edges[i]![a]!;
      return { act: e.action.id };
    },
    chooseReveal: (v, options, canReroll) => {
      const edges = world.graph.edges[at(v)]!;
      const planned = edges[sol.policy[at(v)]!];
      const e = planned?.masks ? planned : edges.find((x) => x.masks != null)!;
      const { placeOf, kept } = optionOrder(e, sol.value, sol.rate);
      const places = options.map((o) => placeOf.get(e.next.indexOf(at(o))));
      if (places.includes(undefined)) throw new Error("simulator: was offered a mod the plan does not know of");
      const first = Math.min(...places.map((p) => p!));
      return canReroll && first >= kept ? null : places.indexOf(first);
    },
  };
}

const STAT = { pct: "local_physical_damage_+%", min: "local_minimum_added_physical_damage", max: "local_maximum_added_physical_damage", speed: "local_attack_speed_+%" };

export interface WeaponSeller {
  cat: CraftCatalog;
  base: WeaponBase;
  /** "% increased Physical Damage" per free socket. */
  runePct: number;
  /** What filling one socket uses up, by exchange id. */
  runes: readonly string[];
  priceOf: (id: string) => number;
  orb: number;
  sideOf: (modId: string) => string | null;
  /** What a buyer pays for a rare with this physical DPS and these side mods. */
  paidAt: (pdps: number, sides: readonly string[]) => number;
  /** The plan's advice for known tiers: divine up to this physical DPS, or null for not at all. */
  divineUpTo: (fixed: { physicalPct: number; flat: number; attackSpeedPct: number }, looseMods: readonly string[], extras: { sides: readonly string[]; sockets: number }) => number | null;
  /** Lowest "% increased Physical Damage" of each priced magic search and what a buyer pays there. */
  magicSteps: ReadonlyArray<{ at: number; paid: number }>;
  /** Told every rare as it is sold, with its physical DPS. */
  onSale?: (item: Item, pdps: number) => void;
}

/** Sells a real item: whole-number rolls on every mod, a rune in every free socket, divined while the plan says so. */
export function weaponSeller(w: WeaponSeller): SimulatorInput["sell"] {
  const socket = w.runes.reduce((n, id) => n + w.priceOf(id), 0);
  const whole = (min: number, max: number, random: () => number): number => min + Math.floor(random() * (max - min + 1));
  return (item, random) => {
    const mods = item.slots.flatMap((s) => (s.kind === "mod" ? [{ id: s.modId, locked: s.locked, stats: w.cat.mods[s.modId]!.stats }] : []));
    const roll = (): number[][] => mods.map((m) => m.stats.map((s) => whole(s.min, s.max, random)));
    const sum = (rolls: number[][], id: string, lockedOnly = false): number => mods.reduce((n, m, k) => n + m.stats.reduce((x, s, j) => (s.id === id && (m.locked || !lockedOnly) ? x + rolls[k]![j]! : x), 0), 0);
    const dps = (r: number[][]): number => sitePhysicalDps(w.base, { physicalPct: sum(r, STAT.pct), flatMin: sum(r, STAT.min), flatMax: sum(r, STAT.max), attackSpeedPct: sum(r, STAT.speed), runePhysicalPct: w.runePct * item.sockets, quality: 20 });
    const extras = { sides: [...new Set(mods.flatMap((m) => w.sideOf(m.id) ?? []))], sockets: item.sockets };
    let rolls = roll();
    if (item.rarity !== "R") return { paid: [...w.magicSteps].sort((a, b) => a.at - b.at).filter((s) => s.at <= sum(rolls, STAT.pct)).pop()?.paid ?? 0, spent: 0 };
    const fixed = { physicalPct: sum(rolls, STAT.pct, true), flat: (sum(rolls, STAT.min, true) + sum(rolls, STAT.max, true)) / 2, attackSpeedPct: sum(rolls, STAT.speed, true) };
    const limit = w.divineUpTo(fixed, mods.filter((m) => !m.locked).map((m) => m.id), extras) ?? -Infinity;
    let orbs = 0;
    while (dps(rolls) < limit) {
      const again = roll();
      // a Divine Orb leaves fractured values alone
      rolls = again.map((r, k) => (mods[k]!.locked ? rolls[k]! : r));
      if (++orbs > 1_000) throw new Error("simulator: divining never reaches the plan's limit");
    }
    w.onSale?.(item, dps(rolls));
    const [paid, runes] = [w.paidAt(dps(rolls), extras.sides), socket * item.sockets];
    // an item that brings less than the runes is let go without them
    return paid > runes ? { paid, spent: orbs * w.orb + runes } : { paid: 0, spent: orbs * w.orb };
  };
}

/** The game around the item: only the target's base and level, and the table it was compiled from, are taken over. */
export function realWorld(cat: CraftCatalog, { spec, weights }: CompiledTarget, rules: RuleOptions): SimulatorInput["world"] {
  return { pool: realPool(cat, weights, spec), writes: realWrites(cat, spec), rules, ilvl: spec.ilvl };
}

export const isFullView = (t: CompiledTarget) => (v: ItemView): boolean => resultsOf(t.spec, stateOf(v)).some((r) => r.full);
