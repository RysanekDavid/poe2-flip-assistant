import { z } from "zod/v3";
import { PRICE_KINDS, PRICE_SOURCES } from "../pricing/contract";
import { ACTION_KINDS, ANSWER_PARTS, READING_CAUSES } from "./types";

/**
 * A finished plan as one document, for a page or another program to show. All money is in Divine Orbs
 * and all chances are 0 to 1. Items are described by the mods a player would read, never by the
 * engine's own classes. Modifier weights are not in it and must never be added.
 *
 * Any change to a field's meaning needs a new version; new optional fields do not.
 */
export const PLAN_DOCUMENT_VERSION = 1 as const;

const money = z.number().finite();
const chance = z.number().min(0).max(1 + 1e-9);
const text = z.string().min(1);
const side = z.enum(["prefix", "suffix"]);

/** One modifier a slot can hold. `text` is the game's wording with the roll range: "(170-179)% increased ...". */
const ModTierSchema = z.object({
  modId: text,
  text,
  /** The affix name on the item ("Merciless"), empty when the game shows none. */
  name: z.string(),
  /** Modifier level, what item levels, orb floors and Omen of Whittling look at. */
  level: z.number().int().nonnegative(),
  /** 1 is the best tier of its kind on this base; null for lich and crafted-only mods. */
  tier: z.number().int().positive().nullable(),
});

const flags = { crafted: z.boolean(), fractured: z.boolean(), desecrated: z.boolean() };

const ItemModSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("mod"),
    side,
    /** Short name, always present: "170-179% Physical Damage", "unwanted suffix", "unwanted lich suffix". */
    label: text,
    wanted: z.boolean(),
    /** An unwanted mod that also keeps a wanted one from landing. */
    blocks: z.string().nullable(),
    /** What it may be, best first. More than one: the plan treats them alike. Empty for "any unwanted mod". */
    options: z.array(ModTierSchema),
    /** On a bought start only: the least first roll searched for (120 for "120%+"); `options` may begin lower. */
    boughtMinimum: z.number().positive().optional(),
    ...flags,
  }),
  /** A Forgemark waiting for the Reforging Bench. */
  z.object({ kind: z.literal("mark"), side, label: text, minModLevel: z.number().int().nonnegative() }),
  /** A desecrated mod nobody has looked at yet. */
  z.object({ kind: z.literal("unrevealed"), side, label: text, bone: z.enum(["gnawed", "preserved", "ancient"]), lich: z.enum(["amanamu", "kurgal", "ulaman"]).nullable() }),
]);
export type DocMod = z.infer<typeof ItemModSchema>;

const ItemSchema = z.object({
  rarity: z.enum(["normal", "magic", "rare"]),
  /** One line of plain text with the same content. */
  label: text,
  mods: z.array(ItemModSchema),
  open: z.object({ prefix: z.number().int().nonnegative(), suffix: z.number().int().nonnegative() }),
  /** Sockets no crafting rune has taken. */
  freeSockets: z.number().int().nonnegative(),
  /** Crafted mods the item may hold: 2 with Astrid's Creativity. */
  craftedLimit: z.number().int().positive(),
});
export type DocItem = z.infer<typeof ItemSchema>;

const PriceSchema = z.object({
  status: z.enum(["priced", "assumed", "unknown"]),
  value: money.nullable(),
  low: money.nullable(),
  high: money.nullable(),
  /** trade = completed exchange trades; ask = what sellers want, not proof that anyone paid it. */
  kind: z.enum(PRICE_KINDS).nullable(),
  source: z.enum(PRICE_SOURCES).nullable(),
  /** When the market was in this state; null for assumed and unknown prices. */
  capturedAt: z.string().datetime().nullable(),
  /** Hours between that and the making of this document. */
  ageHours: z.number().nonnegative().nullable(),
  /** Asks only: sellers whose listing was read, and listings the search found in total. Null where it did not say. */
  sellers: z.number().int().nonnegative().nullable().optional(),
  matched: z.number().int().nonnegative().nullable().optional(),
  reason: text,
});
export type DocPrice = z.infer<typeof PriceSchema>;

const MaterialSchema = z.object({ id: text, label: text, qty: z.number().int().positive(), price: money.nullable() });

const ActionSchema = z.object({
  /** Stable id: "exalt.greater+sinistral". */
  id: text,
  kind: z.enum(ACTION_KINDS),
  label: text,
  materials: z.array(MaterialSchema),
  /** Average cost of doing it once, a reveal's reroll included. */
  cost: money,
  /** Reveals only: how often the offer is not worth taking, and what the fresh set paid for then uses. Missing where the plan never pays for one. */
  reroll: z.object({ chance, materials: z.array(MaterialSchema) }).optional(),
});

/** What the player does with an item instead of crafting on. */
export const STOPS = ["sell", "drop", "use", "new-base", "buy-finished"] as const;

const WhatNextSchema = z.object({
  /** The step to go on with; null when that item is too rare to have a step of its own here. */
  stepId: z.string().nullable(),
  /** The same in words, always present. */
  label: text,
  stop: z.enum(STOPS).nullable(),
});

const OutcomeSchema = z.object({ chance, item: ItemSchema, next: WhatNextSchema });

/**
 * Items the plan treats alike share a step. `item`, `worth`, `sellNow`, `ask`, `outcomes`, `alternatives`
 * and the worths in `choose` are those of the one item shown, the most common of them; what `choose` offers,
 * its order and what to keep hold for all.
 */
const GroupSchema = z.object({
  /**
   * When this step applies, in words: true of every item of this step, and of no item that has another step.
   * "no other mod crafted, desecrated or fractured" and "no other one in the way" (unwanted, in the way of a
   * wanted mod) stand where an item with such a mod belongs elsewhere.
   */
  rule: text,
  /** Different items the walks brought here. Given-up rares that are worth the same count as one. */
  items: z.number().int().positive(),
  /** How much of the step the item shown stands for. */
  shownShare: chance,
});

/**
 * Sell stops whose price counts on Divine Orbs: when another one pays. DPS is counted as the trade site
 * shows it, at 20% quality and with the runes in. An item that fits none of the rules is sold as it is.
 */
const RollAgainSchema = z.object({
  /** All of it in one sentence. */
  text,
  material: MaterialSchema,
  /** Orbs used on average over every item sold here, those that need none included. */
  used: z.number().nonnegative(),
  rules: z.array(z.object({
    /** Mods that decide which rule is meant, in the game's words; empty where there is only one. */
    when: z.array(text),
    /** Use an orb while the physical DPS is lower than this. */
    below: money,
    /** How often the item has these mods, and the orbs it then takes on average. */
    chance,
    used: z.number().nonnegative(),
  })).min(1),
});

/** `when` names the situation it leads to: that step's rule. A lead to the step itself means: do it again. */
const LeadSchema = z.object({ chance, when: text, next: WhatNextSchema });

const StepSchema = z.object({
  id: text,
  /**
   * A situation few attempts meet, told in short: what to do and where it leads. `alternatives`
   * are then empty and `leads` says what can happen; `outcomes` are empty too, except that a "mark"
   * keeps its likeliest one, which shows the mod to mark. These come after all other steps.
   */
  brief: z.literal(true).optional(),
  /**
   * Share of attempts whose LAST base comes past here. An attempt runs up to one sale (sell) or one
   * finished item (goal) and can use up many bases; those given up on the way are not counted here.
   */
  reached: chance,
  /**
   * Share of ALL bases started that come past here, given-up ones included. A base counts once, however
   * often it returns. Steps are chosen by the larger of this and `reached`.
   */
  reachedPerBase: chance.optional(),
  /** Missing where no wording sets these items apart from ones the plan treats differently; then only `item` is meant. */
  group: GroupSchema.optional(),
  item: ItemSchema,
  /** Null at a stop point. */
  action: ActionSchema.nullable(),
  /** Set at a stop point: nothing is crafted any more. */
  stop: z.enum(STOPS).nullable(),
  /**
   * Expected value of the item in hand if the plan is followed, before what it cost so far. In sell mode
   * handling time still to come is charged (`timePricePerHour`), so it can be below `sellNow` at a sale.
   */
  worth: money,
  /**
   * What it sells for; null when nobody knows. The sale share is already taken off, and so are the runes
   * still to be put in (a step of its own, kind "socket", right before the sale; own use has the same step before "use") and the Divine Orbs of
   * `rollAgain`. Both are part of `moneyNeeded` and of the start's `materials`.
   */
  sellNow: money.nullable(),
  /** The mean asking price behind `sellNow`, before all of that; missing where it can't be told. */
  ask: money.optional(),
  /** Most likely first. */
  outcomes: z.array(OutcomeSchema),
  /** Chance of everything not listed in `outcomes`; all of it in a `brief` step. */
  otherOutcomes: chance,
  /**
   * Where ONE use leads, averaged over every item of this step by how often the plan acts on it, with
   * all results of the same situation added up. Most likely first. Missing at a stop point.
   */
  leads: z.array(LeadSchema).optional(),
  /** Chance of everything not in `leads`: too rare to list, or without a step. */
  otherLeads: chance.optional(),
  /** The part of `otherLeads` that has no step in this document either; missing where there is none. */
  noStep: chance.optional(),
  /**
   * Reveals only: the options for every item of the step, in the order to take them. The odds in this
   * document are those of a player who takes the FIRST one on this list that is offered, also where several
   * are worth the same. `keep`: it beats paying for a reroll; those come first. After a reroll the same order
   * holds for the whole list. `name` says it in words no other option of the list has; missing in older
   * documents, whose list left the order of equals open. Only they have `item`, the item with that mod on it.
   */
  choose: z.array(z.object({ item: ItemSchema.optional(), name: text.optional(), mod: ItemModSchema, worth: money, keep: z.boolean() })).nullable(),
  /** Next best things to do and how much they lose. */
  alternatives: z.array(z.object({ id: text, label: text, worse: money })),
  /** Sell stops only; missing where the item is sold with the numbers it has. */
  rollAgain: RollAgainSchema.optional(),
});
export type DocStep = z.infer<typeof StepSchema>;

const RangeSchema = z.object({ mean: money, low: money, high: money });

const StartSchema = z.object({
  id: text,
  label: text,
  base: text,
  ilvl: z.number().int().positive(),
  item: ItemSchema,
  owned: z.boolean(),
  price: PriceSchema,
  chosen: z.boolean(),
  /** Sell: profit of one base. Goal: minus the expected cost of reaching it. Null without a price. */
  net: money.nullable(),
  /**
   * Sell: profit per hour of handling, what starts are ranked by. Null for a loss, an owned item, and
   * where the listings known to be worth buying don't last an hour: see `supply`.
   */
  perHour: money.nullable(),
  /**
   * Sell: the listings behind `price`. `read` of the cheapest were looked at, `matched` is all the search
   * found. `worthBuying` of those read ask less than the plan makes of them; buying just these and
   * following the plan brings `total`, in `sales` sales and `hours` of handling. Missing where nobody read any.
   */
  supply: z.object({ read: z.number().int().nonnegative(), matched: z.number().int().nonnegative().nullable(), worthBuying: z.number().int().nonnegative(), total: money, sales: z.number().nonnegative(), hours: z.number().nonnegative() }).optional(),
  /** The most the start may cost. */
  worthPaying: money,
  /** Up to one sale (sell) or one finished item (goal): eight attempts in ten lie between low and high. */
  result: RangeSchema.nullable(),
  /**
   * The same stretch: what is spent on bases and materials, those that go into the item at the end included, and what covers eight attempts in ten. For
   * an owned item in goal mode the stretch ends where it is given up; see `ownItem` for the rest.
   */
  moneyNeeded: z.object({ mean: money, eightInTen: money }).nullable(),
  /** Bases used up per finished item; null when the plan never makes one. */
  basesPerFinished: z.number().positive().nullable(),
  /** Sell only: mean number of bases bought up to one sale. Missing where nothing sells, and in older documents. */
  basesPerSale: z.number().positive().optional(),
  /** Sell only: chance that the first sale brings less than was spent on the way to it, from simulated walks. */
  noProfitChance: chance.optional(),
  /**
   * How ALL bases of this start end: dropped for nothing, sold without being finished, finished (sold or
   * kept). Adds up to 1. A goal plan never counts on a sale, so its given-up bases are all `dropped`.
   */
  basesEnd: z.object({ dropped: chance, soldUnfinished: chance, finished: chance }).optional(),
  /** Handling time of one sale (sell) or one finished item (goal), every base in between included; waiting for a buyer is not. */
  secondsPerItem: z.number().nonnegative().optional(),
  /** Used on average over the stretch of `moneyNeeded`, most used first. `assumed`: nobody measured this price. */
  materials: z.array(z.object({ id: text, label: text, used: z.number().nonnegative(), cost: money.nullable(), assumed: z.boolean() })).optional(),
  /**
   * Goal only: what selling the misses could bring per finished item, at this share of the ask. `net` and
   * `result` do NOT count on it; `leaves` is what would remain to pay. `moneyNeeded` has to be there first either way.
   */
  misses: z.object({ saleShare: z.number().positive(), bring: money, seconds: z.number().nonnegative(), leaves: money }).optional(),
  /** Goal only: what the finished item is worth beyond a plain one on average: welcome mods with a worth the player gave, or what measured asks say of better ones. `net` does not count it. */
  extras: money.optional(),
  /**
   * Goal, owned items only: the chance that this item is given up, and the money still needed until an
   * item is finished, bought bases after giving up included. The owned item's own worth is not in it.
   */
  ownItem: z.object({ givenUp: chance, untilFinished: money }).optional(),
  first: z.object({ id: text, label: text }),
});

const WantedSchema = z.object({ label: text, side, options: z.array(ModTierSchema) });

const VerdictSchema = z.object({
  kind: z.enum(["craft", "sell-as-is", "buy", "skip", "unknown"]),
  text,
  /** Prices or facts without which there is no verdict. */
  missing: z.array(z.string()),
  /** Unpriced materials that could change a "buy" or "skip" and could not be tried. */
  unchecked: z.array(z.string()),
  breakEven: z.object({ of: text, value: money }).nullable(),
});

const SearchedSchema = PriceSchema.extend({ id: text, label: text, /** Lowest physical DPS searched for. */ minDps: money });
const AskSchema = z.object({ value: money, low: money, high: money, /** The search, or the two it lies between. */ from: z.array(SearchedSchema).min(1) });

/** Physical DPS: the average one, and the range eight in ten fall into. */
const DpsSchema = z.object({ typical: money, low: money, high: money });

/** Beside `craftCost`; missing in older documents, whose verdict looked at money alone. */
const craftTimes = {
  craftSeconds: z.number().nonnegative().optional(),
  /** Money and time together, the time at `plan.timePricePerHour`: what the start and the verdict were chosen by. */
  craftWithTime: money.optional(),
  /** Craft only if one like it is asked at more than this. */
  worthPaying: money.optional(),
};

/** Goal documents: the finished item against what is for sale, all in asks. What `verdict` rests on. */
const BuyingSchema = z.object({
  /** "not-measured": nobody measured a price that settles it; the plan is then only the cheapest way to craft it. */
  decision: z.enum(["buy", "craft", "not-measured"]),
  /** All of it in plain words. */
  text,
  /** Physical DPS of the finished item with runes in its free sockets: the average, and the range eight in ten fall into. */
  finishedDps: DpsSchema,
  /** Wished mods with damage of another kind, which `finishedDps` leaves out: where there are any, it is not what the item does. */
  notInDps: z.array(text).optional(),
  /** Average cost of crafting it in money alone, runes for its free sockets included. */
  craftCost: money,
  ...craftTimes,
  /** Handling time of buying one, taken off in `worthPaying`. */
  buySeconds: z.number().nonnegative().optional(),
  /**
   * The cheapest way to an item that just meets the goal, where the steps pay for a better one. For
   * comparison only: the document has no steps for it. `verdict.breakEven` is then about this one.
   */
  plain: z.object({ craftCost: money, ...craftTimes, finishedDps: DpsSchema }).optional(),
  /** One with the same DPS and every wanted mod; null where nobody measured that. */
  same: AskSchema.nullable(),
  /** The same DPS without the mods in `missing`: one like the finished item costs at least about this. */
  floor: AskSchema.nullable(),
  missing: z.array(text),
  /** The cheapest measured one with every wanted mod and more damage than the usual finished one: better, not equal. `beats`: share of finished ones with no more damage. */
  stronger: AskSchema.extend({ beats: chance, /** Wished mods the search did not name: it only asked for the damage they add. */ notAsked: z.array(text).optional() }).nullable(),
});

const PlanSchema = z.object({
  startId: text,
  /** Sell: what an hour of handling is charged at, which is what the plan earns. Goal: what the player said an hour is worth; 0 where only money counts. */
  timePricePerHour: money,
  /** From the first step onwards, each step before the ones it leads to where the plan has no loops. */
  steps: z.array(StepSchema).min(1),
  /** Share of the items met by the last base of an attempt that have a step here. */
  covered: chance,
  /** The same over all bases started. */
  coveredPerBase: chance.optional(),
  /**
   * Chance that a base comes to an item that has neither a line in the step before nor a step here, before it
   * is finished, sold or given up. Worked out from the plan's odds for a player who goes by the texts and lists alone.
   */
  strayShare: chance.optional(),
  /** The same up to one sale (sell) or one finished item (goal), every base on the way included. */
  strayPerItem: chance.optional(),
  /**
   * How often, up to one sale or one finished item, a result has a step here that the step before it does
   * not list (`otherLeads` less `noStep`): the step is then found by the mods on the item. An average count, not a chance.
   */
  unlistedPerItem: z.number().nonnegative().optional(),
  /** How attempts end, most common first, as the last craft leaves the item: runes for free sockets go in after that. `sale` and `ask` mean what a step's `sellNow` and `ask` do. */
  ends: z.array(z.object({ chance, item: ItemSchema, sale: money.nullable(), ask: money.optional(), finished: z.boolean() })),
  /** Chance that an attempt ends on the finished item. */
  finished: chance,
  typicalMiss: z.object({ item: ItemSchema, sale: money.nullable(), ask: money.optional() }).nullable(),
  /** Walks through the plan behind these shares. */
  walks: z.number().int().positive(),
});

const closeCallMore = {
  /** `label` in a player's words. */
  plain: text.optional(),
  /** What would have to be different: the odds, a price, how long trading takes, or how an open rule reads. */
  cause: z.enum(READING_CAUSES).optional(),
  /** What it changes: `start` and `first` name the new ones, `turns` the new verdict. */
  changes: z.array(z.enum(ANSWER_PARTS)).optional(),
};

export const PlanDocumentSchema = z.object({
  schemaVersion: z.literal(PLAN_DOCUMENT_VERSION),
  id: text,
  title: text,
  league: text,
  createdAt: z.string().datetime(),
  /** sell: most profit per hour of handling. goal: cheapest way to the wanted item. */
  mode: z.enum(["sell", "goal"]),
  itemClass: text,
  goal: z.object({
    label: text,
    wanted: z.array(WantedSchema),
    /** Results from best to least; each need is met by a mod of its own. `finished` ones end the craft. */
    results: z.array(z.object({ label: text, finished: z.boolean(), needs: z.array(z.object({ count: z.number().int().positive(), anyOf: z.array(text).min(1) })) })),
  }),
  verdict: VerdictSchema,
  /** Goal only; missing in older documents and where the plan never finishes one. */
  buying: BuyingSchema.optional(),
  /** Best first; the chosen one is marked. */
  starts: z.array(StartSchema),
  /** Null when no start has a price. */
  plan: PlanSchema.nullable(),
  /** Sell only: the best plan if items sell for this share of the ask. `current` is the one shown above. */
  saleShares: z.array(z.object({ share: z.number().positive(), current: z.boolean(), startId: text, startLabel: text, net: money, perHour: money.nullable(), pays: z.boolean(), first: text })),
  /** Null when not checked; empty when nothing tried changes the answer. */
  closeCalls: z.array(z.object({ id: text, label: text, start: text, first: text, turns: z.string().nullable(), ...closeCallMore })).nullable(),
  /**
   * Sorted by material: prices nobody measured, and where the answer would change if they were wrong. Found
   * by solving the whole plan again; missing when that was not done. Only the first change on each side of
   * the assumed price is given; an empty `turns` means none between `from` and `to`.
   */
  turningPrices: z.array(z.object({
    id: text, label: text, assumed: money, from: money, to: money,
    /** From `price` on, away from the assumed one. `inRange`: inside the range the assumed price was given with. */
    turns: z.array(z.object({ price: money, side: z.enum(["below", "above"]), inRange: z.boolean(), changes: z.array(z.enum(ANSWER_PARTS)), start: text, first: text, turns: z.string().nullable() })),
  })).optional(),
  prices: z.object({
    materials: z.array(PriceSchema.extend({ id: text, label: text })),
    /** What one Divine Orb bought when the prices were taken; null where nobody knows. */
    perDivine: z.object({ exalted: z.number().positive().nullable(), chaos: z.number().positive().nullable(), capturedAt: z.string().datetime().nullable() }).optional(),
    /** What finished items were seen at, before the sale share. */
    sales: z.array(PriceSchema.extend({ id: text, label: text })),
  }),
  odds: z.object({ source: text, patch: text, inferredTiers: z.number().int().nonnegative() }),
  /** Seconds per kind of handling, in both modes; null only where a plan was made without times. */
  handling: z.object({ click: z.number(), reveal: z.number(), buy: z.number(), sell: z.number() }).nullable(),
  assumptions: z.array(text),
  leftOut: z.array(text),
  notes: z.array(text),
  /**
   * The three lists above once more, one by one: `player` ones in plain words and fit to show, `developer`
   * ones in the exact words above, for whoever checks the engine.
   */
  remarks: z.array(z.object({ about: z.enum(["assumption", "left-out", "note"]), audience: z.enum(["player", "developer"]), text })).optional(),
});
export type PlanDocument = z.infer<typeof PlanDocumentSchema>;
