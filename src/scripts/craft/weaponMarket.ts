import { readFileSync } from "node:fs";
import { z } from "zod/v3";
import { unknownPrice, type AssumedPrice } from "../../core/craft/pricing/contract";
import type { PriceStep } from "../../core/craft/pricing/steps";
import type { WeaponBase } from "../../core/craft/pricing/weaponDps";
import { isWanted, type CompiledTarget } from "../../core/craft/engine/compile";
import type { FinishedMarket, FinishedSearch } from "../../core/craft/engine/buyCompare";
import { priceForLevel, supplyOf } from "../../core/craft/engine/coverage";
import { replayItem, type OwnedItem } from "../../core/craft/engine/corpus/replay";
import { GoalSchema, modsOfWish, type CraftGoalInput } from "../../core/craft/engine/goal";
import type { PricedBy } from "../../core/craft/engine/measuredExtras";
import { lowRolls } from "../../core/craft/engine/modText";
import type { PlanInput, StartOption } from "../../core/craft/engine/plan";
import { assumedPrice, type EngineQuote, type QuoteEnd, type Valuer } from "../../core/craft/engine/prices";
import { makeState } from "../../core/craft/engine/state";
import type { ListedSupply } from "../../core/craft/engine/supply";
import { addsDamage } from "../../core/craft/engine/weaponRolls";
import { sideOfMods, weaponValuer, type Rune, type SideMod, type WeaponSaleInput } from "../../core/craft/engine/weaponValue";
import { BOW_BASES, BOW_KEY_BANDS, BOW_WHITES } from "../../core/craft/targets/physicalBow";
import { SWORD_BASES } from "../../core/craft/targets/physicalTwoHandSword";
import { comboFor, type CraftCatalog } from "../../core/tools/craftmoves/catalog";
import { bowSideMods, dpsSteps, finishedSearches, type BowPrices } from "./planInputs";

/** What weapons of one base sell and cost, from the price files. */

export interface WeaponMarket {
  itemClass: string;
  name: string;
  base: WeaponBase;
  steps: readonly PriceStep[];
  sideMods: readonly SideMod[];
  /** Magic bases by "at least this much % physical", at an item level the search covers. */
  magic: ReadonlyArray<{ step: number; ilvl: number; quote: EngineQuote; supply?: ListedSupply }>;
  whites: ReadonlyArray<{ ilvl: number; quote: EngineQuote; supply?: ListedSupply }>;
  /** Searches for finished weapons; empty where nobody made any. */
  finished: readonly FinishedSearch[];
}

/** Bows with base stats from the game data, whether or not anybody measured what they cost. */
const KNOWN_BOWS: ReadonlyArray<{ id: string; name: string; stats: WeaponBase }> = [...BOW_BASES, { id: "guardian", name: "Guardian Bow", stats: { physicalMin: 53, physicalMax: 88, attackTimeMs: 870 } }];

/** Taken where the base is not said: a measured one, so that stats and prices belong together. */
const UNSAID = "Obliterator Bow";

/** `base` null = not said. A base without stats is refused, and one nobody measured has unknown prices. */
export function bowMarket(cat: CraftCatalog, quotes: BowPrices, league: string, base: string | null): WeaponMarket {
  const asked = KNOWN_BOWS.find((b) => b.name === (base ?? UNSAID));
  if (!asked) throw new Error(`no base stats for "${base}", so nobody can say what damage it does. Known: ${KNOWN_BOWS.map((b) => b.name).join(", ")}`);
  const priceOf = (id: string, ilvl: number): { quote: EngineQuote; supply?: ListedSupply } => {
    const found = quotes.get(id);
    return found ? { quote: priceForLevel(found, ilvl), supply: supplyOf(found) } : { quote: unknownPrice(league, `${id} was not measured`) };
  };
  return {
    itemClass: "Bows", name: asked.name, base: asked.stats, steps: dpsSteps(quotes), sideMods: bowSideMods(cat, quotes), finished: finishedSearches(quotes),
    magic: BOW_KEY_BANDS.map((k) => ({ step: k.step, ilvl: k.ilvl, ...priceOf(`${asked.id}-magic-${k.step}`, k.ilvl) })),
    whites: BOW_WHITES.map((w) => ({ ilvl: w.ilvl, ...priceOf(`${asked.id}-${w.search}`, w.ilvl) })),
  };
}

/** A price one seller mentions says little about its range: an assumption, three times what measured bow asks spread. */
const HEARD_RANGE = 0.3;

/** Prices heard in cases, for item classes nobody measured. */
const HeardSchema = z.object({ source: z.string().min(1), capturedAt: z.number().int().positive(), steps: z.array(z.object({ at: z.number(), value: z.number().positive() })).min(1), magic: z.record(z.number().positive()) });

export function swordMarket(path: string, league: string, base: string | null): WeaponMarket {
  const heard = HeardSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  const quote = (value: number): AssumedPrice => assumedPrice(value, `${heard.source}, ${new Date(heard.capturedAt).toISOString().slice(0, 10)}, taken to hold in ${league}`, { low: value * (1 - HEARD_RANGE), high: value * (1 + HEARD_RANGE) });
  // a case can name two bases; the first one is the item it opens with
  const at = (b: string): number => (base?.includes(b) ? base.indexOf(b) : Infinity);
  const name = Object.keys(SWORD_BASES).sort((a, b) => at(a) - at(b))[0]!;
  return {
    itemClass: "Two Hand Swords", name, base: SWORD_BASES[name]!, steps: heard.steps.map((s) => ({ at: s.at, quote: quote(s.value) })), sideMods: [],
    magic: BOW_KEY_BANDS.flatMap((k) => (heard.magic[k.classId] == null ? [] : [{ step: k.step, ilvl: k.ilvl, quote: quote(heard.magic[k.classId]!) }])),
    whites: [], finished: [],
  };
}

/** The item in hand. What it would sell for is what crafting on it gives up; where nobody knows, that stays unknown. */
export function ownedStart(cat: CraftCatalog, target: CompiledTarget, owned: OwnedItem, valueOf: Valuer, league: string, worth: number | null): { start: StartOption; read: readonly string[] } {
  const reading = replayItem(cat, target, owned);
  if ("unscorable" in reading) throw new Error(`the owned item can't be read: ${reading.unscorable}`);
  const v = valueOf(reading.state);
  const price = worth != null ? assumedPrice(worth, "what it would sell for, typed in on the command line")
    : v.value == null ? unknownPrice(league, `nobody knows what it would sell for: ${v.unknown.join(", ")}`)
    : assumedPrice(v.value, `what it would sell for on average over the rolls its mods can have${v.unknown.length > 0 ? `; rolls ${v.unknown.join(", ")} count as nothing` : ""}`);
  return { start: { id: "owned", label: "the item you own", ilvl: target.spec.ilvl, state: reading.state, price, owned: true }, read: reading.assumed };
}

const PHYSICAL_FAMILY = "LocalPhysicalDamagePercent";

/** The wanted class a "% increased Physical Damage" of at least `step` falls into; null when the target has none for it. */
function bandClass(cat: CraftCatalog, t: CompiledTarget, step: number): string | null {
  const tiers = comboFor(cat, t.spec.itemClass, t.spec.base)!.prefix[PHYSICAL_FAMILY]!;
  // the tier whose range the step lies in: the best one that starts at or below it
  const [best] = Object.keys(tiers).map((id) => ({ id, low: lowRolls(cat.mods[id]!.text)[0]! })).filter((x) => x.low <= step).sort((a, b) => b.low - a.low);
  if (!best || cat.mods[best.id]!.level > t.spec.ilvl) return null;
  const id = t.classOf(best.id);
  return isWanted(t.classes.get(id)!) ? id : null;
}

/** Bought bases as starts, in the words of a compiled target. A magic base without a wanted mod is no start. */
export function marketStarts(cat: CraftCatalog, m: WeaponMarket, targetAt: (ilvl: number) => CompiledTarget): StartOption[] {
  const whites = m.whites.map((w): StartOption => ({ id: `white-${w.ilvl}`, label: `white ${m.name}, item level ${w.ilvl}`, ilvl: w.ilvl, state: makeState({ rarity: "N" }), price: w.quote, ...(w.supply ? { supply: w.supply } : {}) }));
  const magic = m.magic.flatMap((b): StartOption[] => {
    const t = targetAt(b.ilvl);
    const classId = bandClass(cat, t, b.step);
    if (classId == null) return [];
    // a bought magic base is planned with a dead second mod: what a listing usually has
    return [{ id: `magic-${b.step}`, label: `magic ${m.name} with ${b.step}%+ physical, item level ${b.ilvl}`, ilvl: b.ilvl, state: makeState({ rarity: "M", prefix: [classId], suffix: ["ns1"] }), price: b.quote, boughtMinimum: b.step, ...(b.supply ? { supply: b.supply } : {}) }];
  });
  return [...whites, ...magic];
}

export interface ValuerOptions {
  cat: CraftCatalog;
  league: string;
  saleShare: number;
  rune: Rune;
  /** Which end of the measured asks to use for rares and for magic bases; the two can be off in opposite ways. */
  rares?: QuoteEnd;
  magics?: QuoteEnd;
  /** Price of a Divine Orb, where it is not the unit. */
  divine?: number;
}

/** Everything a sale depends on. */
export const marketSale = (m: WeaponMarket, o: ValuerOptions, target: CompiledTarget): WeaponSaleInput =>
  ({ cat: o.cat, target, base: m.base, league: o.league, steps: m.steps, sideMods: m.sideMods, magic: m.magic.map((b) => ({ at: b.step, quote: b.quote })), saleShare: o.saleShare, rune: o.rune, ...(o.divine == null ? {} : { divine: o.divine }) });

const OTHER_DAMAGE = /added_(fire|cold|lightning|chaos)_damage/;

/** Measured asks for finished weapons of this market, to hold a goal's plan against; null where nobody made such searches. */
export function finishedMarket(m: WeaponMarket, o: ValuerOptions): FinishedMarket | null {
  if (m.finished.length === 0) return null;
  const sideOf = sideOfMods(m.sideMods);
  return {
    league: o.league, searches: m.finished,
    covers: (modId) => {
      const side = sideOf(modId);
      return side ? { side } : addsDamage(o.cat.mods[modId]!) ? "damage" : null;
    },
    addsOther: (modId) => o.cat.mods[modId]!.stats.some((s) => OTHER_DAMAGE.test(s.id)),
    dpsOf: (target) => {
      const valueOf = weaponValuer(marketSale(m, o, target));
      return (s) => valueOf(s).dps!();
    },
  };
}

/** More than any roll is worth: the item is priced with the rolls it has. */
const NEVER_DIVINED = 1e6;

/**
 * What finished weapons are asked at, to tell what a better one is worth to a player who keeps it: the full
 * ask, with the rolls it has. Null where nobody measured any. With a priced side mod among the wishes only
 * damage counts, read from weapons `without` it: every finished item has that mod, what it adds was only
 * measured on strong ones, and what two of them together add was never measured.
 */
export function askedWorth(cat: CraftCatalog, m: WeaponMarket, o: ValuerOptions, goal: CraftGoalInput): { by: PricedBy; of: PlanInput["valuer"]; without: readonly string[] } | null {
  if (!m.steps.some((s) => s.quote.status === "priced")) return null;
  const sideOf = sideOfMods(m.sideMods);
  const without = [...new Set(GoalSchema.parse(goal).wanted.flatMap((w) => modsOfWish(cat, goal, w)).filter((id) => sideOf(id) != null).map((id) => cat.mods[id]!.text))];
  const sided = without.length > 0;
  return {
    without,
    by: (modId) => (addsDamage(cat.mods[modId]!) ? "damage" : !sided && sideOf(modId) != null ? "side" : null),
    of: marketValuer(sided ? { ...m, sideMods: [] } : m, { ...o, saleShare: 1, divine: NEVER_DIVINED }),
  };
}

/** What an item of this market sells for as it is. */
export function marketValuer(m: WeaponMarket, o: ValuerOptions): PlanInput["valuer"] {
  // weakly held: a goal is read again a dozen times, each with a target and thousands of values of its own
  const made = new WeakMap<CompiledTarget, Valuer>();
  return (target) => {
    const known = made.get(target);
    if (known) return known;
    const input = marketSale(m, o, target);
    const [rare, magic] = [weaponValuer({ ...input, end: o.rares ?? "value" }), weaponValuer({ ...input, end: o.magics ?? "value" })];
    const valuer: Valuer = (s) => (s.rarity === "R" ? rare(s) : magic(s));
    made.set(target, valuer);
    return valuer;
  };
}
