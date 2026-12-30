import { RARELY } from "../../core/craft/engine/effort";
import { HANDLING, type HandlingTimes } from "../../core/craft/engine/handling";
import type { Item } from "../../core/craft/engine/simulator/item";
import type { Route } from "../../core/craft/engine/plan";
import type { EngineState } from "../../core/craft/engine/types";
import { amountOf, type MaterialPrices } from "../../core/craft/engine/prices";
import { isFullView, planView, realWorld, weaponSeller } from "../../core/craft/engine/simulator/fromPlan";
import { simulate, type ItemView, type PlanView, type SimulatorInput, type SimulatorResult } from "../../core/craft/engine/simulator/run";
import { seededRandom } from "../../core/craft/engine/walks";
import { divineAdvice, paidCurve, saleCurve, sideOfMods, type WeaponSaleInput } from "../../core/craft/engine/weaponValue";
import type { CraftCatalog } from "../../core/tools/craftmoves/catalog";

export interface RouteSimulation {
  cat: CraftCatalog;
  times?: HandlingTimes;
  route: Route;
  prices: MaterialPrices;
  sell: SimulatorInput["sell"];
  /** Own use: what goes into the finished item; nothing by default. */
  keep?: SimulatorInput["keep"];
  /** Own use: given-up items that are sold on, which the plan itself doesn't count on. None by default. */
  sellsMiss?: (s: EngineState) => boolean;
  /** Somebody else at the bench: takes the plan and answers in its place. */
  follow?: (plan: PlanView) => PlanView;
  /** Told every item sold and what it brought, less what went into it right before. */
  onSold?: (item: Item, money: number) => void;
  runs: number;
  seed: number;
}

const priceBy = (prices: MaterialPrices) => (id: string): number => {
  const amount = amountOf(prices.quote(id));
  if (amount == null) throw new Error(`simulator: the plan uses ${id}, which has no price`);
  return amount;
};

/** For items nobody sells: an own-use plan. */
export const NOT_SOLD: SimulatorInput["sell"] = () => ({ paid: 0, spent: 0 });

/** Plays one route of a plan on real items. */
export function simulateRoute({ cat, route, prices, sell, keep, sellsMiss, follow = (plan) => plan, onSold, runs, seed, times = HANDLING }: RouteSimulation): SimulatorResult {
  const { world } = route;
  const { ctx } = world;
  const t = ctx.target;
  const s = route.start.state;
  const start: ItemView = { ...s, prefix: s.prefix.tokens, suffix: s.suffix.tokens };
  return simulate({
    world: realWorld(cat, t, ctx.rules),
    plan: follow(planView(world, route.solution, sellsMiss)),
    classOf: t.classOf,
    start: { item: start, price: route.price ?? 0 },
    times,
    priceOf: priceBy(prices),
    sell: (item, random) => {
      const sold = sell(item, random);
      onSold?.(item, sold.paid - sold.spent);
      return sold;
    },
    ...(keep ? { keep } : {}),
    isFull: isFullView(t),
    again: (route.earnings?.sold ?? 0) > RARELY,
    random: seededRandom(seed),
  }, runs);
}

export interface WeaponSimulation extends Omit<RouteSimulation, "sell" | "cat"> {
  sale: WeaponSaleInput;
  /** Told every rare as it is sold, with its physical DPS. */
  onSale?: (item: Item, pdps: number) => void;
}

/** The same for a weapon, sold by the damage its mods really rolled. */
export function simulateWeapon({ sale, onSale, ...rest }: WeaponSimulation): SimulatorResult {
  const paid = paidCurve(sale);
  const sell = weaponSeller({
    cat: sale.cat,
    base: sale.base,
    runePct: sale.rune.physicalPct,
    runes: sale.rune.materials.flatMap((m) => Array.from({ length: m.qty }, () => m.id)),
    priceOf: priceBy(rest.prices),
    sideOf: sideOfMods(sale.sideMods),
    ...(onSale ? { onSale } : {}),
    orb: sale.divine ?? 1,
    paidAt: (dps, sides) => paid(dps, sides) ?? 0,
    divineUpTo: divineAdvice(sale, saleCurve(sale)),
    magicSteps: sale.magic.flatMap((s) => {
      const ask = amountOf(s.quote, sale.end);
      return ask == null ? [] : [{ at: s.at, paid: ask * sale.saleShare }];
    }),
  });
  const priceOf = priceBy(rest.prices);
  const socket = sale.rune.materials.reduce((n, m) => n + m.qty * priceOf(m.id), 0);
  return simulateRoute({ keep: (item) => socket * item.sockets, ...rest, cat: sale.cat, sell });
}
