import { z } from "zod/v3";
import { comboFor, type AffixSide, type CraftCatalog } from "../../tools/craftmoves/catalog";
import { alloysFor } from "../../tools/planner/alloyOutcomes";
import { essencesFor } from "../../tools/planner/essenceOutcomes";
import { linesOf, lowRolls, modName, template } from "./modText";
import { defineTarget, type TargetSpec, type TargetSpecInput } from "./target";

/**
 * A goal in a player's words: which mods the item must have, how good, and how many of them are
 * enough. It is turned into a target by the same rules for every class, base and mod; nothing here
 * knows a recipe.
 */

const OptionSchema = z
  .object({
    /** The mod's text; numbers may be "#". A number without a tier or value means "at least this". */
    mod: z.string().min(1).optional(),
    /** One exact modifier, by catalog id. */
    modId: z.string().min(1).optional(),
    /** Worst tier that will do, 1 = the best there is on this item. */
    minTier: z.number().int().positive().nullish(),
    minValue: z.number().nullish(),
  })
  .refine((o) => (o.mod == null) !== (o.modId == null), "name a mod by its text or by its id");
export type GoalOption = z.infer<typeof OptionSchema>;

const WishSchema = z.object({
  label: z.string().min(1).optional(),
  side: z.enum(["prefix", "suffix"]),
  /** Any one of these fulfils the wish. */
  anyOf: z.array(OptionSchema).min(1),
  /** How many different ones of these the wish takes. */
  count: z.number().int().min(1).max(3).default(1),
  /** Where fewer than all wishes are enough: this one is needed in any case. */
  required: z.boolean().default(false),
});
export type Wish = z.infer<typeof WishSchema>;

/**
 * Welcome but not needed: another mod, or a better tier of a wished one. Worth what the player gives for
 * it or what a price says, never a guess: null means nobody knows, which the plan says instead of
 * counting nothing in silence.
 */
const ExtraSchema = z.object({
  label: z.string().min(1).optional(),
  side: z.enum(["prefix", "suffix"]),
  anyOf: z.array(OptionSchema).min(1),
  /** In Divine Orbs, for each such mod on the finished item. */
  worth: z.number().nonnegative().nullable(),
  /** Where the worth comes from. */
  from: z.string().min(1).default("the player"),
  /** No worth of its own: measured asks price the whole finished item with it (measuredExtras.ts). */
  measured: z.boolean().default(false),
});
export type Extra = z.infer<typeof ExtraSchema>;

export const GoalSchema = z
  .object({
    label: z.string().min(1),
    itemClass: z.string().min(1),
    base: z.string().min(1),
    ilvl: z.number().int().positive(),
    /** May be more than an item holds, when fewer are enough. */
    wanted: z.array(WishSchema).min(1).max(8),
    /** How many wishes make the item good enough; all of them by default. */
    enough: z.number().int().positive().optional(),
    extras: z.array(ExtraSchema).max(20).default([]),
  })
  .refine((g) => (g.enough ?? g.wanted.length) <= g.wanted.length, "more wishes needed than there are")
  .refine((g) => g.wanted.filter((w) => w.required).length <= (g.enough ?? g.wanted.length), "more required wishes than are enough");
export type CraftGoal = z.infer<typeof GoalSchema>;
export type CraftGoalInput = z.input<typeof GoalSchema>;

/** A mod asked for without a tier: its third best or better, the tier a Greater Essence writes. */
export const USUAL_TIER = 3;

/** One modifier an item of the goal's base can have, however it gets there. */
interface Candidate {
  modId: string;
  text: string;
  level: number;
  /** "pool": rolled by orbs. The rest come from bones, essences and alloys, in one strength each. */
  from: "pool" | "other";
}

function candidatesOf(cat: CraftCatalog, g: Pick<CraftGoal, "itemClass" | "base">, side: AffixSide): Candidate[] {
  const combo = comboFor(cat, g.itemClass, g.base);
  if (!combo) throw new Error(`goal: ${g.base} (${g.itemClass}) is not in the craft catalog`);
  const read = (modId: string, from: Candidate["from"]): Candidate[] => {
    const m = cat.mods[modId];
    return m && m.side === side ? [{ modId, text: m.text, level: m.level, from }] : [];
  };
  const pool = Object.values(combo[side]).flatMap((tiers) => Object.keys(tiers).flatMap((id) => read(id, "pool")));
  const known = new Set(pool.map((c) => c.modId));
  const other = [...Object.values(combo.desecrated).flatMap((tiers) => Object.keys(tiers)), ...[...essencesFor(g.itemClass), ...alloysFor(g.itemClass)].map((w) => w.modId)];
  return [...pool, ...[...new Set(other)].filter((id) => !known.has(id)).flatMap((id) => read(id, "other"))];
}

/** Lowest roll of the line that reads like the wish, first number first. */
const rollOf = (c: Candidate, line: string): number => {
  const raw = c.text.split("\n").find((l) => template(l) === line) ?? c.text;
  return lowRolls(raw)[0] ?? 0;
};

/**
 * Every modifier that fulfils one option. Tiers are counted among those orbs roll. A mod from a bone
 * or an essence has no tier: it counts when the wanted line is on it and rolls at least as high as
 * the worst tier that will do, or when the wish names no tier or value at all.
 */
function modsFor(all: readonly Candidate[], o: GoalOption, side: AffixSide): string[] {
  if (o.modId != null) {
    if (!all.some((c) => c.modId === o.modId)) throw new Error(`goal: ${o.modId} can't be a ${side} here`);
    return [o.modId];
  }
  const text = o.mod!;
  const wanted = template(text);
  const typed = /#/.test(text) ? undefined : lowRolls(text)[0];
  const minValue = o.minValue ?? (o.minTier == null ? typed : undefined);
  const free = o.minTier == null && minValue == null;
  const pool = all.filter((c) => c.from === "pool" && template(c.text) === wanted).sort((a, b) => b.level - a.level);
  const good = pool.filter((c, i) => (o.minTier != null ? i < o.minTier : minValue != null ? rollOf(c, wanted) >= minValue : i < USUAL_TIER));
  // a value above every tier's lowest roll can still be rolled on the best one
  const tiers = good.length > 0 ? good : pool.slice(0, 1);
  const floor = minValue ?? (tiers.length > 0 ? Math.min(...tiers.map((c) => rollOf(c, wanted))) : 0);
  const others = all.filter((c) => c.from === "other" && (template(c.text) === wanted || linesOf(c.text).includes(wanted)) && (free || pool.length === 0 || rollOf(c, wanted) >= floor));
  const made = [...tiers, ...others].map((c) => c.modId);
  if (made.length === 0) throw new Error(`goal: no ${side} reads "${text}" on this item`);
  return made;
}

/** Every modifier that fulfils a wish or an extra. */
export function modsOfWish(cat: CraftCatalog, g: Pick<CraftGoal, "itemClass" | "base">, w: { side: AffixSide; anyOf: readonly GoalOption[] }): string[] {
  const all = candidatesOf(cat, g, w.side);
  return [...new Set(w.anyOf.flatMap((o) => modsFor(all, o, w.side)))];
}

/** Can an item of this base have such a mod at all? For lists that name mods of several weapons. */
export function canHave(cat: CraftCatalog, item: Pick<CraftGoal, "itemClass" | "base">, side: AffixSide, option: GoalOption): boolean {
  const wanted = option.mod == null ? null : template(option.mod);
  return candidatesOf(cat, item, side).some((c) => (wanted == null ? c.modId === option.modId : template(c.text) === wanted || linesOf(c.text).includes(wanted)));
}

/** How much of the goal the search keeps apart; the later ones are for goals too large for the first. */
export const GOAL_DETAIL = ["full", "wishes", "lucky-keys", "merged"] as const;
export type GoalDetail = (typeof GOAL_DETAIL)[number];

const LEFT_OUT: Readonly<Record<GoalDetail, string | null>> = {
  full: null,
  wishes: "The goal has too many items to search them all: a wish that several kinds of mod fulfil counts as one, so what can still land after one of them is averaged and costs can be off by a few percent.",
  "lucky-keys": "The goal has too many items to search them all: a rare without any wanted mod that ONLY luck gives (no essence or alloy writes it) is given up instead of crafted on.",
  merged: "The goal has too many items to search them all: wishes that can stand in for each other on one side count as one, so the plan does not say which of them landed, and a rare without a wanted mod only luck gives is given up.",
};

/** The same for a player. */
export const DETAIL_PLAIN: Readonly<Record<GoalDetail, string | null>> = {
  full: null,
  wishes: "This goal allows too many different items to plan each one, so different mods that fulfil one wish are treated as the same. Costs can be off by a few percent.",
  "lucky-keys": "This goal allows too many different items to plan each one, so a rare is given up once it has none of the wanted mods that only luck gives.",
  merged: "This goal allows too many different items to plan each one, so some of the wanted mods are treated as the same, and a rare is given up once it has none of those that only luck gives.",
};

interface Resolved extends Wish {
  id: string;
  title: string;
  modIds: readonly string[];
  /** An essence or alloy can write it. */
  writable: boolean;
  /** Wishes it stands for: more than one once merged. */
  stands: number;
}

const titleOf = (w: Pick<Wish, "label" | "count" | "anyOf">): string => w.label ?? `${w.count > 1 ? `${w.count} of: ` : ""}${optionsText(w)}`;
const optionsText = (w: Pick<Wish, "anyOf">): string => w.anyOf.map((o) => `${o.mod?.includes("#") ? modName(o.mod) : (o.mod ?? o.modId)}${o.minTier ? ` (tier ${o.minTier} or better)` : o.minValue ? ` (${o.minValue}+)` : ""}`).join(" or ");

function resolve(cat: CraftCatalog, g: CraftGoal): Resolved[] {
  const written = new Set([...essencesFor(g.itemClass).filter((e) => e.tier === "greater" || e.tier === "perfect"), ...alloysFor(g.itemClass)].map((w) => w.modId));
  const taken = new Set<string>();
  return g.wanted.map((w, i) => {
    const all = candidatesOf(cat, g, w.side);
    // a mod can fulfil one wish only: the first that names it
    const modIds = [...new Set(w.anyOf.flatMap((o) => modsFor(all, o, w.side)))].filter((id) => !taken.has(id));
    if (modIds.length === 0) throw new Error(`goal: wish ${i + 1} (${titleOf(w)}) asks for nothing the wishes before it don't`);
    const lowest = Math.min(...modIds.map((id) => cat.mods[id]!.level));
    if (lowest > g.ilvl) throw new Error(`goal: "${titleOf(w)}" needs item level ${lowest}, the item has ${g.ilvl}`);
    modIds.forEach((id) => taken.add(id));
    return { ...w, id: `w${i + 1}`, title: titleOf(w), modIds, writable: modIds.some((id) => written.has(id)), stands: 1 };
  });
}

/** Wishes that are not each needed on their own become one per side. */
function merge(wishes: readonly Resolved[], all: boolean): Resolved[] {
  const loose = wishes.filter((w) => !all && !w.required && w.count === 1);
  const merged = (["prefix", "suffix"] as const).flatMap((side): Resolved[] => {
    const own = loose.filter((w) => w.side === side);
    if (own.length < 2) return own;
    return [{ ...own[0]!, title: own.map((w) => w.title).join(" or "), modIds: own.flatMap((w) => w.modIds), writable: own.some((w) => w.writable), stands: own.length }];
  });
  return [...wishes.filter((w) => !loose.includes(w)), ...merged];
}

/** Serle's Triumph opens a fourth suffix, for a socket. */
const MOST = { prefix: 3, suffix: 4 } as const;

/** Every way to have enough: the required wishes and so many of the others. */
function choices(wishes: readonly Resolved[], enough: number): Resolved[][] {
  const needed = wishes.filter((w) => w.required);
  const rest = wishes.filter((w) => !w.required).flatMap((w) => Array.from({ length: w.stands }, () => w));
  const pick = (from: readonly Resolved[], n: number): Resolved[][] => (n === 0 ? [[]] : from.flatMap((w, i) => pick(from.slice(i + 1), n - 1).map((p) => [w, ...p])));
  const made = pick(rest, enough - needed.length).map((p) => [...needed, ...p]).filter((p) => (["prefix", "suffix"] as const).every((side) => p.reduce((n, w) => n + (w.side === side ? w.count : 0), 0) <= MOST[side]));
  return [...new Map(made.map((p) => [p.map((w) => w.id).join(","), p])).values()];
}

/** One class of the target: a wish, or one kind of mod that fulfils it. */
interface Kind {
  id: string;
  label: string;
  modIds: string[];
  worth?: number;
}

/** An extra the plan can aim for, and its mods. `worth` is missing where asks price the whole item. */
interface PricedExtra {
  id: string;
  title: string;
  side: AffixSide;
  modIds: readonly string[];
  worth?: number;
}

const extraTitle = (x: Extra): string => titleOf({ label: x.label, count: 1, anyOf: x.anyOf });

function pricedExtras(cat: CraftCatalog, g: CraftGoal): PricedExtra[] {
  const taken = new Set<string>();
  return g.extras.flatMap((x, i): PricedExtra[] => {
    if (x.worth == null && !x.measured) return [];
    // a mod named twice counts once, at the first worth
    const modIds = modsOfWish(cat, g, x).filter((id) => !taken.has(id));
    modIds.forEach((id) => taken.add(id));
    return modIds.length === 0 ? [] : [{ id: `e${i + 1}`, title: extraTitle(x), side: x.side, modIds, ...(x.worth == null ? {} : { worth: x.worth }) }];
  });
}

/** Mods of a wish that are worth extra become a kind of their own; it still fulfils the wish. */
const splitByWorth = (kinds: readonly Kind[], extras: readonly PricedExtra[]): Kind[] =>
  kinds.flatMap((k) => {
    const better = extras.flatMap((x): Kind[] => {
      const modIds = k.modIds.filter((id) => x.modIds.includes(id));
      return modIds.length === 0 ? [] : [{ id: `${k.id}${x.id}`, label: `${k.label}, ${x.title}`, modIds, ...(x.worth == null ? {} : { worth: x.worth }) }];
    });
    const rest = k.modIds.filter((id) => !better.some((b) => b.modIds.includes(id)));
    return [...(rest.length > 0 ? [{ ...k, ...(better.length > 0 ? { label: `${k.label}, other tiers` } : {}), modIds: rest }] : []), ...better];
  });

/** What the plan can't count because nobody said what it is worth. */
export const unknownExtras = (input: CraftGoalInput): string[] => GoalSchema.parse(input).extras.filter((x) => x.worth == null && !x.measured).map(extraTitle);

/** An extra in words; a better tier of a wish says of which one. */
function welcomeText(cat: CraftCatalog, g: CraftGoal, wishes: readonly Resolved[], x: Extra): string {
  const ids = modsOfWish(cat, g, x);
  const wish = x.measured ? wishes.find((w) => ids.every((id) => w.modIds.includes(id))) : null;
  const worth = x.measured ? "worth what measured asks say an item with it costs more" : x.worth == null ? "worth unknown, so not counted" : `worth ${x.worth} div each (${x.from})`;
  return `welcome, not needed: ${wish ? `${wish.title}, ` : ""}${extraTitle(x)}, ${worth}`;
}

/** Kinds of mod keep each other from landing in different ways, so they are told apart where the search allows. */
function kindsOf(cat: CraftCatalog, w: Resolved, apart: boolean): Kind[] {
  const byGroup = new Map<string, string[]>();
  for (const id of w.modIds) {
    const key = [...cat.mods[id]!.groups].sort().join();
    byGroup.set(key, [...(byGroup.get(key) ?? []), id]);
  }
  if (!apart || byGroup.size === 1) return [{ id: w.id, label: w.title, modIds: [...w.modIds] }];
  const kinds = [...byGroup.values()].map((modIds) => ({ modIds, name: modName(cat.mods[modIds[0]!]!.text) }));
  // "Attack Speed" alone would also be true of the one that adds something for the Companion
  return kinds.map(({ modIds, name }, i) => ({ id: `${w.id}k${i + 1}`, label: kinds.some((k) => k.name.startsWith(`${name}, `)) ? `plain ${name}` : name, modIds }));
}

/** The target of a goal, with what it had to leave out at this level of detail. */
export function goalTarget(cat: CraftCatalog, input: CraftGoalInput, detail: GoalDetail = "full"): { spec: TargetSpec; leftOut: readonly string[] } {
  const g = GoalSchema.parse(input);
  const enough = g.enough ?? g.wanted.length;
  const exact = resolve(cat, g);
  const wishes = detail === "merged" ? merge(exact, enough === g.wanted.length) : exact;
  const lucky = wishes.filter((w) => !w.writable);
  const isKey = (w: Resolved): boolean => detail === "full" || detail === "wishes" || lucky.length === 0 || lucky.includes(w);
  const ways = choices(wishes, enough);
  if (ways.length === 0) throw new Error("goal: more mods on one side than an item can hold");
  const extras = pricedExtras(cat, g);
  const kinds = new Map(wishes.map((w) => [w.id, splitByWorth(kindsOf(cat, w, detail === "full"), extras)]));
  const wished = new Set(wishes.flatMap((w) => w.modIds));
  const beside = extras.map(({ title, ...x }) => ({ ...x, label: title, role: "accepted" as const, modIds: x.modIds.filter((id) => !wished.has(id)) })).filter((x) => x.modIds.length > 0);
  const classes: TargetSpecInput["classes"] = wishes.flatMap((w) => kinds.get(w.id)!.map((k, _, all) => ({ ...k, ...(all.length > 1 && w.count === 1 ? { wish: w.title } : {}), role: isKey(w) ? "key" as const : "accepted" as const, side: w.side })));
  const needsOf = (way: readonly Resolved[]): TargetSpecInput["results"][number]["needs"] => [...new Map(way.map((w) => [w.id, w])).values()].map((w) => ({ anyOf: kinds.get(w.id)!.map((k) => k.id), count: w.count * way.filter((x) => x.id === w.id).length }));
  const why = LEFT_OUT[detail];
  return {
    spec: defineTarget({
      id: "goal", label: g.label, itemClass: g.itemClass, base: g.base, ilvl: g.ilvl, whittleSplit: 1, classes: [...classes, ...beside],
      results: ways.map((way, i) => ({ id: `way${i + 1}`, label: ways.length === 1 ? g.label : way.map((w) => w.title).join(" + "), grade: 1, rarity: "R" as const, full: true, needs: needsOf(way) })),
      evidence: [`The player's goal: ${enough} of ${g.wanted.length} wished mods${g.wanted.some((w) => w.required) ? ", the required ones among them" : ""}.`, ...exact.map((w) => `${w.title}: ${w.modIds.map((id) => cat.mods[id]!.text.replaceAll("\n", " / ")).join(" | ")}`), ...g.extras.map((x) => welcomeText(cat, g, exact, x))],
    }),
    leftOut: why && (detail !== "merged" || wishes.length < exact.length || lucky.length > 0) ? [why] : [],
  };
}
