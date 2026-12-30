/* A small hand-written plan document for the page's tests. Every number is made up: it holds no
 * modifier weight, no listing and nothing measured. */
import { PlanDocumentSchema, type DocItem, type DocMod, type DocPrice, type DocStep, type PlanDocument } from "../core/craft/engine/planDocument";

export const FIXTURE_NOW = Date.parse("2026-12-29T12:00:00.000Z");
export const FIXTURE_LEAGUE = "Plan Test League";
const CAPTURED = "2026-12-29T11:00:00.000Z";

type Mod = Extract<DocMod, { kind: "mod" }>;

export function mod(label: string, side: "prefix" | "suffix", over: Partial<Mod> = {}): Mod {
  return { kind: "mod", side, label, wanted: true, blocks: null, options: [], crafted: false, fractured: false, desecrated: false, ...over };
}

const PHYS = mod("155-169% Physical Damage", "prefix", { options: [{ modId: "m1", text: "(155-169)% increased Physical Damage", name: "Flaring", level: 73, tier: 2 }] });
/** The same mod on a bought start, which carries the number searched for. */
const SEARCHED = mod(PHYS.label, "prefix", { options: (PHYS as Mod).options, boughtMinimum: 160 });
const FLAT = mod("flat Physical Damage, third tier or better", "prefix", { crafted: true });
const DEAD = mod("unwanted suffix", "suffix", { wanted: false });
const SPEED = mod("Attack Speed, 14%+", "suffix");

export function item(rarity: DocItem["rarity"], mods: DocMod[]): DocItem {
  const on = (side: "prefix" | "suffix"): number => mods.filter((m) => m.side === side).length;
  const cap = rarity === "normal" ? 0 : rarity === "magic" ? 1 : 3;
  return { rarity, label: `${rarity}: ${mods.map((m) => m.label).join(" + ") || "no mods"}`, mods, open: { prefix: cap - on("prefix"), suffix: cap - on("suffix") }, freeSockets: 2, craftedLimit: 1 };
}

export function price(value: number | null, over: Partial<DocPrice> = {}): DocPrice {
  if (value === null) return { status: "unknown", value: null, low: null, high: null, kind: null, source: null, capturedAt: null, ageHours: null, reason: "no seller found", ...over };
  return { status: "priced", value, low: value * 0.8, high: value * 1.4, kind: "ask", source: "trade2", capturedAt: CAPTURED, ageHours: 1, reason: "third cheapest seller", ...over };
}

type Start = PlanDocument["starts"][number];

export function start(id: string, label: string, over: Partial<Start> = {}): Start {
  return {
    id, label, base: "Warmonger Bow", ilvl: 81, item: item("magic", [SEARCHED, DEAD]), owned: false, chosen: false,
    price: price(4.8), net: 8.7, perHour: 40, worthPaying: 13.5, result: { mean: 9, low: -6, high: 22 },
    moneyNeeded: { mean: 13, eightInTen: 20 }, basesPerFinished: 1.9, first: { id: "essence", label: "Greater Essence of Abrasion" },
    ...over,
  };
}

const ESSENCE = { id: "essence.greater", kind: "essence" as const, label: "Greater Essence of Abrasion", cost: 0.4, materials: [{ id: "greater-essence-of-abrasion", label: "Greater Essence of Abrasion", qty: 1, price: 0.4 }] };
const EXALT = { id: "exalt.perfect", kind: "exalt" as const, label: "Perfect Exalted Orb", cost: 2.1, materials: [{ id: "perfect-exalted-orb", label: "Perfect Exalted Orb", qty: 1, price: 2.1 }] };

const RARE = item("rare", [PHYS, FLAT, DEAD]);
const HIT = item("rare", [PHYS, FLAT, DEAD, SPEED]);
const MISS = item("rare", [PHYS, FLAT, DEAD, mod("unwanted suffix", "suffix", { wanted: false })]);

const step = (over: Partial<DocStep> & Pick<DocStep, "id" | "item">): DocStep => ({
  reached: 1, action: null, stop: null, worth: 12, sellNow: 3, outcomes: [], otherOutcomes: 0, choose: null, alternatives: [], ...over,
});

export const STEPS: DocStep[] = [
  step({
    id: "step-1", item: item("magic", [PHYS, DEAD]), action: ESSENCE, worth: 13.5,
    outcomes: [{ chance: 1, item: RARE, next: { stepId: "step-2", label: "Perfect Exalted Orb", stop: null } }],
  }),
  step({
    id: "step-2", item: RARE, action: EXALT,
    outcomes: [
      { chance: 0.62, item: MISS, next: { stepId: "step-4", label: "sell it as it is", stop: "sell" } },
      { chance: 0.36, item: HIT, next: { stepId: "step-3", label: "sell it as it is", stop: "sell" } },
      { chance: 0.02, item: item("rare", [PHYS, FLAT]), next: { stepId: null, label: "drop it, it brings nothing", stop: "drop" } },
    ],
  }),
  step({ id: "step-3", item: HIT, stop: "sell", reached: 0.36, sellNow: 35, worth: 35 }),
  step({ id: "step-4", item: MISS, stop: "sell", reached: 0.05, sellNow: 3, worth: 3 }),
];

const STARTS: Start[] = [
  start("warmonger-pp2", "magic Warmonger Bow with 155%+ physical, item level 81", { chosen: true, basesPerSale: 1.8, noProfitChance: 0.77 }),
  start("warmonger-white-82", "white Warmonger Bow, item level 82", { item: item("normal", []), price: price(0.05), net: -1.2, perHour: null, moneyNeeded: { mean: 30, eightInTen: 48 }, basesPerFinished: 160 }),
  start("warmonger-pp4", "magic Warmonger Bow with 120%+ physical, item level 81", { price: price(0.57), net: 2.5, perHour: 12, moneyNeeded: { mean: 2, eightInTen: 3.5 } }),
  start("obliterator-pp1", "magic Obliterator Bow with 170%+ physical, item level 82", { base: "Obliterator Bow", price: price(null), net: null, perHour: null, result: null, moneyNeeded: null, basesPerFinished: null }),
];

const BASE: PlanDocument = {
  schemaVersion: 1, id: "bow-sell", title: "Physical bow", league: FIXTURE_LEAGUE, createdAt: CAPTURED, mode: "sell", itemClass: "Bows",
  goal: {
    label: "Physical bow",
    wanted: [{ label: "155-169% Physical Damage", side: "prefix", options: [] }, { label: "Attack Speed, 14%+", side: "suffix", options: [] }],
    results: [{ label: "finished bow", finished: true, needs: [{ count: 1, anyOf: ["155-169% Physical Damage"] }, { count: 1, anyOf: ["Attack Speed, 14%+"] }] }],
  },
  verdict: { kind: "craft", text: "CRAFT", missing: [], unchecked: [], breakEven: null },
  starts: STARTS,
  plan: {
    startId: "warmonger-pp2", timePricePerHour: 40, steps: STEPS, covered: 0.98, finished: 0.36, walks: 2000,
    ends: [{ chance: 0.6, item: MISS, sale: 3, finished: false }, { chance: 0.36, item: HIT, sale: 35, finished: true }],
    typicalMiss: { item: MISS, sale: 3 },
  },
  saleShares: [1, 0.8, 0.6, 0.4].map((share) => ({ share, current: share === 0.8, startId: "warmonger-pp2", startLabel: STARTS[0]!.label, net: 30 * share - 15, perHour: share > 0.5 ? 40 * share : null, pays: share > 0.5, first: "Greater Essence of Abrasion" })),
  closeCalls: [],
  prices: {
    materials: [{ id: "perfect-exalted-orb", label: "Perfect Exalted Orb", ...price(2.1, { kind: "trade", source: "cx" }) }],
    sales: [{ id: "full", label: "finished bow", ...price(35) }],
  },
  odds: { source: "test table", patch: "1.0.1", inferredTiers: 2 },
  handling: { click: 3, reveal: 10, buy: 40, sell: 60 },
  assumptions: ["Items sell at 80% of the asking price."],
  leftOut: ["No price, so never used: serles-triumph, sovereign-iron.", "A high-level mod."],
  notes: [],
};

/** A copy to change freely, checked against the schema so a test cannot invent a document shape. */
export const planDocument = (over: Partial<PlanDocument> = {}): PlanDocument => PlanDocumentSchema.parse(structuredClone({ ...BASE, ...over }));

const GUESS = { id: "sanguine-iron", label: "Sanguine Iron", ...price(0.8, { status: "assumed", low: 0.6, high: 1.2, kind: null, source: null, capturedAt: null, ageHours: null, reason: "typed in" }) };
const IRON = { id: "mark.iron", kind: "mark" as const, label: "Sanguine Iron", cost: 0.8, materials: [{ id: "sanguine-iron", label: "Sanguine Iron", qty: 1, price: 0.8 }] };

/** The sale plan with its second step spending a price nobody measured. */
export function guessedDocument(worse = 0.1): PlanDocument {
  const steps = structuredClone(STEPS);
  steps[1] = { ...steps[1]!, action: IRON, alternatives: [{ id: "sell", label: "sell it as it is", worse }] };
  return planDocument({ plan: { ...BASE.plan!, steps }, prices: { ...BASE.prices, materials: [...BASE.prices.materials, GUESS] } });
}

/** Two made-up tiers of one element, best first. */
const tiers = (element: string) => [1, 2].map((tier) => ({ modId: `${element}${tier}`, text: `Adds (${30 - tier * 10}-${35 - tier * 10}) to (40-50) ${element} Damage`, name: "x", level: 80 - tier, tier }));

/** A named item instead of a sale: `gross` is what is spent, `net` that less what failed items bring back. */
export function goalDocument(net = -11.2, gross = 11.5): PlanDocument {
  const white = start("white-81", "white Warmonger Bow, item level 81", {
    item: item("normal", []), chosen: true, price: price(0.05), net, perHour: null, result: { mean: net, low: -24, high: -2 }, moneyNeeded: { mean: gross, eightInTen: 18 }, basesPerFinished: 28.3, secondsPerItem: 2000,
  });
  const fire = "Adds # to # Fire Damage";
  const cold = "Adds # to # Cold Damage";
  return planDocument({
    id: "goal", title: "Elemental bow", mode: "goal",
    goal: {
      label: "Elemental bow", wanted: [{ label: fire, side: "prefix", options: tiers("Fire") }, { label: cold, side: "prefix", options: tiers("Cold") }, { label: "#% increased Attack Speed", side: "suffix", options: [] }],
      results: [{ label: "Elemental bow", finished: true, needs: [{ count: 2, anyOf: [fire, cold] }, { count: 1, anyOf: ["#% increased Attack Speed"] }] }],
    },
    verdict: { kind: "craft", text: "CRAFT, starting with white Warmonger Bow: expected cost 11.2 div and 33 minutes of handling", missing: [], unchecked: [], breakEven: null },
    starts: [white],
    plan: { ...BASE.plan!, startId: white.id, finished: 1, typicalMiss: null, ends: [] },
    saleShares: [],
  });
}
