import type { DocItem, DocMod, PlanDocument } from "../../../core/craft/engine/planDocument";
import type { ItemView, ItemViewLine } from "../../../core/itemView";
import type { DocStart } from "./answerModel";
import { boughtFloor, floored, type BoughtFloor } from "./boughtFloor";
import { welcomeOf } from "./choiceModel";
import { plainName } from "./plainNames";

/** A plan document's item as the shared in-game item window draws it. */

export interface ItemContext {
  base: string;
  itemClass: string;
  ilvl: number | null;
  /** The least the bought base was searched with; shown instead of the tier's range. */
  floor?: BoughtFloor | null;
  /** The rune the plan fills free sockets with, and how many the bought base can have; null without one. */
  runes?: { label: string; sockets: number } | null;
}

function runesOf(start: DocStart): ItemContext["runes"] {
  // read off the shopping list, which a plan in the list still carries
  const rune = start.materials?.find((m) => m.id.endsWith("-rune"));
  return rune ? { label: rune.label, sockets: start.item.freeSockets + (start.item.craftedLimit > 1 ? 1 : 0) } : null;
}

export const contextOf = (doc: PlanDocument, start: DocStart): ItemContext => ({ base: start.base, itemClass: doc.itemClass, ilvl: start.ilvl, floor: boughtFloor(doc), runes: runesOf(start) });

const RARITY = { normal: "Normal", magic: "Magic", rare: "Rare" } as const;
const ASTRID = "Astrid's Creativity: one more crafted modifier";

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

type Worded = Pick<ItemViewLine, "text" | "hint">;

const ROLL = /\((\d+)-(\d+)\)/g;

/** Tiers that read the same but for their numbers, as one line from the lowest roll to the highest. */
function merged(options: ReadonlyArray<{ text: string }>): string | null {
  const shape = (text: string): string => text.replace(ROLL, "#");
  const [first] = options;
  if (!first || options.some((o) => shape(o.text) !== shape(first.text))) return null;
  const rolls = options.map((o) => [...o.text.matchAll(ROLL)].map((m) => [Number(m[1]), Number(m[2])] as const));
  if (rolls[0]!.length === 0) return null;
  let at = 0;
  return first.text.replace(ROLL, () => {
    const column = rolls.map((r) => r[at]!);
    at += 1;
    return `(${Math.min(...column.map(([low]) => low))}-${Math.max(...column.map(([, high]) => high))})`;
  });
}

/** A name that says its own numbers or tiers is not given a tier on top. */
const namesNoTier = (label: string): boolean => !/\d|\btier\b/.test(label);

/** Several tiers the plan treats alike: the name, and the least that counts. */
function manyTiers(mod: Extract<DocMod, { kind: "mod" }>): Worded {
  const name = capital(plainName(mod.label));
  const tiers = mod.options.flatMap((o) => (o.tier === null ? [] : [o.tier]));
  // an unwanted mod is described, not wished for, so "or better" would ask the player for it
  if (!mod.wanted || !namesNoTier(mod.label) || tiers.length !== mod.options.length) return { text: merged(mod.options) ?? name };
  // options are listed best first, so the last one is the least that counts
  return { text: `${name}, tier ${Math.max(...tiers)} or better`, hint: `At least: ${mod.options.at(-1)!.text}` };
}

function wordsOf(mod: DocMod): Worded {
  if (mod.kind !== "mod") return { text: capital(mod.label) };
  const blocks = mod.blocks ? ` (blocks ${plainName(mod.blocks)})` : "";
  // one possible mod reads in the game's own words
  const words = mod.options.length === 1 ? { text: mod.options[0]!.text } : mod.options.length === 0 ? { text: capital(mod.label) } : manyTiers(mod);
  return { ...words, text: `${words.text}${blocks}` };
}

function originOf(mod: DocMod): ItemViewLine["origin"] {
  if (mod.kind === "unrevealed") return "hidden";
  if (mod.kind === "mark") return "junk";
  if (mod.fractured) return "fractured";
  if (mod.desecrated) return "desecrated";
  if (mod.crafted) return "crafted";
  return mod.wanted ? "explicit" : "junk";
}

/** Keys follow the mod, not its slot, so the window marks only what a step really changed. */
function linesOf(mods: readonly DocMod[], floor: BoughtFloor | null | undefined): ItemViewLine[] {
  const seen = new Map<string, number>();
  return mods.map((mod) => {
    const id = `${mod.kind}|${mod.side}|${mod.label}`;
    const nth = seen.get(id) ?? 0;
    seen.set(id, nth + 1);
    const least = floored(mod, floor);
    const line = { key: `${id}|${nth}`, side: mod.side, origin: originOf(mod), tier: null, target: false };
    return least ? { ...line, text: least.text, hint: least.hint } : { ...line, ...wordsOf(mod) };
  });
}

function view(context: ItemContext, rest: Pick<ItemView, "rarity" | "lines" | "open" | "sockets" | "augments">): ItemView {
  return {
    name: null,
    baseName: context.base,
    itemClass: context.itemClass,
    ilvl: context.ilvl,
    properties: [],
    quality: 0,
    qualityNote: null,
    implicits: [],
    corrupted: false,
    sanctified: false,
    ...rest,
  };
}

/** A filled socket is no longer free, and the document does not name what is in it: the plan's runes do. */
const filled = (item: DocItem, context: ItemContext): string[] =>
  context.runes ? Array<string>(Math.max(0, context.runes.sockets - item.freeSockets - (item.craftedLimit > 1 ? 1 : 0))).fill(context.runes.label) : [];

export function itemView(item: DocItem, context: ItemContext): ItemView {
  const astrid = item.craftedLimit > 1;
  const runes = filled(item, context);
  return view(context, {
    rarity: RARITY[item.rarity],
    lines: linesOf(item.mods, context.floor),
    open: item.rarity === "normal" ? null : item.open,
    sockets: item.freeSockets + (astrid ? 1 : 0) + runes.length,
    augments: [...(astrid ? [ASTRID] : []), ...runes],
  });
}

const LEFTOVERS = "Other mods don't matter";

export interface Shopping {
  item: ItemView;
  /** Said instead of listing the mods that make no difference; null when there are none. */
  note: string | null;
}

/** An item to look for or aim at: only what matters, so filler never reads as a wish. */
export function shoppingView(item: DocItem, context: ItemContext): Shopping {
  const mods = item.mods.filter((m) => m.kind !== "mod" || m.wanted);
  return { item: { ...itemView({ ...item, mods }, context), open: null }, note: mods.length < item.mods.length ? LEFTOVERS : null };
}

/** The item to buy: its roll minimum is the number typed into the trade search. */
export function boughtView(item: DocItem, context: ItemContext): Shopping {
  return shoppingView(item, { ...context, floor: context.floor && { ...context.floor, onBought: true } });
}

export interface AimedItem extends Shopping {
  /** What it is seen to sell for; null when nobody priced it or the plan never reaches it. */
  sale: number | null;
  /** Share of tries that end this well or better; null for a goal the plan never reaches. */
  chance: number | null;
  /** What sellers ask for it on average, before the share and the costs taken off `sale`. */
  ask: number | null;
}

type End = NonNullable<PlanDocument["plan"]>["ends"][number];

const wantedCount = (end: End): number => end.item.mods.filter((m) => m.kind === "mod" && m.wanted).length;

/** The finished end with the most wanted mods, the likeliest of those. */
function bestEnd(ends: readonly End[]): { end: End; chance: number } | null {
  const finished = ends.filter((e) => e.finished);
  if (finished.length === 0) return null;
  const most = Math.max(...finished.map(wantedCount));
  const top = finished.filter((e) => wantedCount(e) === most);
  return { end: top.reduce((a, b) => (b.chance > a.chance ? b : a)), chance: top.reduce((n, e) => n + e.chance, 0) };
}

interface Wish {
  name: string;
  /** The worst tier the goal accepts, 1 being the best; null when the document names none. */
  tier: number | null;
  /** The least roll of that tier, in the game's words. */
  least: string | null;
}

/** The mod's own name, without what the plan adds to tell its classes apart. */
const ownName = (label: string): string => label.replace(/^plain /, "").replace(/, other tiers$/, "");

function wishOf(doc: PlanDocument, label: string): Wish {
  const tiered = (doc.goal.wanted.find((w) => w.label === label)?.options ?? []).filter((o) => namesNoTier(label) && o.tier !== null);
  const worst = tiered.reduce<(typeof tiered)[number] | null>((a, b) => (a === null || b.tier! > a.tier! ? b : a), null);
  return { name: plainName(ownName(label)), tier: worst?.tier ?? null, least: worst?.text ?? null };
}

/** A mod with one number is asked for by that number: players read rolls, not tiers. */
const ONE_ROLL = /^\+?\((\d+)-\d+\)(%?) ([^()\n]+)$/;

function rolled(least: string | null): string | null {
  const found = least === null ? null : ONE_ROLL.exec(least);
  // "17%+ to …", without the sign that would read "+17%+"
  return found ? `${found[1]}${found[2]}+ ${found[3]}` : null;
}

/** How a wish reads: its least roll where one number says it, else its name and tier. */
const wished = (wish: Wish): string => rolled(wish.least) ?? `${wish.name}${wish.tier === null ? "" : `, tier ${wish.tier} or better`}`;

/** "(or Amanamu's 12-18% version)": a second mod that meets the same wish, with numbers of its own. */
function companionVersion(doc: PlanDocument, anyOf: readonly string[]): string | null {
  const [option] = doc.goal.wanted.find((w) => anyOf.includes(w.label) && w.label.endsWith("also for Companions"))?.options ?? [];
  const rolls = option && /^\((\d+)-(\d+)\)%/.exec(option.text);
  return rolls ? `(or ${option.name.replace(/^of /, "")}'s ${rolls[1]}-${rolls[2]}% version)` : null;
}

/** A mod the goal asks for, worded as its item window words it, so both are read as the same thing. */
export function askedText(doc: PlanDocument, label: string): string {
  // the plan's name for "this mod or its companion version" is the mod's name with a note after a comma
  const [first] = label.split(", ");
  const need = doc.goal.results.find((r) => r.finished)?.needs.find((n) => n.anyOf.some((name) => name === label || ownName(name) === first));
  const text = need && needLine(doc, need.anyOf, 0).text;
  // a need that any of several mods meets would ask the player for the wrong one
  if (!need || !text || text.startsWith("One of: ")) return plainName(label);
  const other = label.includes(" or ") ? companionVersion(doc, need.anyOf) : null;
  return other ? `${text} ${other}` : text;
}

/** "One of: A, B, tier 2 or better" for the first of a kind; a second line only points back. */
function needLine(doc: PlanDocument, anyOf: readonly string[], nth: number): Worded {
  const byName = new Map<string, Wish>();
  const other = new Set<string>();
  // "X, best tier" next to "X" adds nothing to what is accepted
  const widest = anyOf.filter((label) => !anyOf.some((other) => other !== label && label.startsWith(`${ownName(other)}, `)));
  // mods that read the same are one wish, and the one with a tier says what is accepted
  for (const label of widest) {
    const w = wishOf(doc, label);
    // the two-line version for a companion counts too, with rolls of its own
    if (label.includes(" / ")) other.add(w.name);
    if (!byName.get(w.name)?.tier) byName.set(w.name, w);
  }
  const wishes = [...byName.values()];
  if (nth > 0) return { text: wishes.length === 1 ? wishes[0]!.name : "Another one of those" };
  const shared = wishes.every((w) => rolled(w.least) === null && w.tier === wishes[0]!.tier);
  const tier = wishes[0]!.tier === null ? "" : `, tier ${wishes[0]!.tier} or better`;
  const listed = shared ? `${wishes.map((w) => w.name).join(", ")}${tier}` : wishes.map(wished).join("; ");
  const companions = wishes.filter((w) => w.tier !== null && other.has(w.name)).map((w) => w.name.replace(/^Increased /, ""));
  const names = companions.length > 0 ? `${listed} (or a companion ${companions.join(", ")} mod)` : listed;
  const least = wishes.flatMap((w) => (w.least ? [w.least] : []));
  return { text: wishes.length === 1 ? names : `One of: ${names}`, ...(least.length > 0 ? { hint: `At least: ${least.join("; ")}` } : {}) };
}

/** The goal written as an item: what was asked for, not one of the ways it can turn out. */
function goalItem(doc: PlanDocument, context: ItemContext): ItemView | null {
  const result = doc.goal.results.find((r) => r.finished);
  if (!result) return null;
  const sideOf = (label: string): "prefix" | "suffix" | "any" => doc.goal.wanted.find((w) => w.label === label)?.side ?? "any";
  const lines = result.needs.flatMap((need, i) =>
    Array.from({ length: need.count }, (_, n): ItemViewLine => ({ key: `goal|${i}|${n}`, side: sideOf(need.anyOf[0]!), origin: "explicit", ...needLine(doc, need.anyOf, n), tier: null, target: true })),
  );
  return view(context, { rarity: "Rare", lines, open: null, sockets: 0, augments: [] });
}

/** The item to aim for: the best finished item the plan ends on, else the goal itself. */
export function aimedItem(doc: PlanDocument, context: ItemContext): AimedItem | null {
  // a goal is the item that was named; a sale plan is judged by the best one it ends on
  const best = doc.mode === "sell" ? bestEnd(doc.plan?.ends ?? []) : null;
  if (best) return { ...shoppingView(best.end.item, context), sale: best.end.sale, ask: best.end.ask ?? null, chance: best.chance };
  const item = goalItem(doc, context);
  const welcome = welcomeOf(doc);
  return item ? { item, note: welcome && `Welcome, not needed: ${welcome}`, sale: null, ask: null, chance: null } : null;
}
