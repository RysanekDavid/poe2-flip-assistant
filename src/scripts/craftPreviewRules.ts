/*
 * What testCraftPreview holds a recipe preview against: the game's affix limits, where each
 * modifier can come from, what a guide step is able to change, and the recipe's own leg specs.
 * Every function returns the problems it found, so the test names all of them at once.
 */
import type { CraftRecipe, GuideStep, RecipeLegSpec, RecipeStatSpec } from "../core/craftRecipes";
import type { PreviewData } from "../core/craftPreview/previewData";
import { shownText } from "../core/craftPreview/resolve";
import type { PreviewStep, RecipePreview } from "../core/craftPreview/schema";
import type { ItemState, StateLine } from "../core/craftPreview/state";
import { comboFor, type CraftCatalog } from "../core/tools/craftmoves/catalog";
import { ESSENCE_FACTS } from "./craftEssenceFacts";

export interface RuleCtx {
  cat: CraftCatalog;
  data: PreviewData;
  recipe: CraftRecipe;
  itemClass: string;
}

const FORGEMARKS: ReadonlySet<string> = new Set(["auric-gold", "sanguine-iron"]);
// A Fracturing Orb is not here: it locks a modifier that is already on the item, it never adds one.
const FRACTURED_LINE_SOURCES: ReadonlySet<string> = new Set([...FORGEMARKS, "essence-of-the-breach"]);
const RANK = { Normal: 0, Magic: 1, Rare: 2 } as const;
const inPools = (pools: readonly Record<string, Record<string, number>>[], id: string): boolean =>
  pools.some((p) => Object.values(p).some((tiers) => id in tiers));

const matIds = (step: GuideStep): string[] => (step.mats ?? []).map((m) => m.id);

/** An essence row quotes the hybrid wording; on a one-defence base the game writes that defence only. */
function writes(fact: string, modLine: string): boolean {
  if (fact === modLine) return true;
  const hybrid = "increased Armour, Evasion and Energy Shield";
  return fact.endsWith(hybrid) && modLine.startsWith(fact.slice(0, -hybrid.length)) && /increased (Armour|Evasion Rating|Energy Shield)$/.test(modLine);
}

/** A crafted line must be what one of the step's essences / alloys / liquids writes on this class. */
function craftedProblem(ctx: RuleCtx, modId: string, step: GuideStep): string | null {
  const lines = ctx.cat.mods[modId]!.text.split("\n");
  const ok = matIds(step).some((mat) => (ESSENCE_FACTS[mat]?.[ctx.itemClass] ?? []).some((fact) => lines.some((l) => writes(fact, l))));
  return ok ? null : `crafted ${modId} is not written by any of the step's materials (${matIds(step).join(", ")})`;
}

/** Can this modifier exist on this base at this item level, from where the preview says? */
export function sourceProblems(ctx: RuleCtx, preview: RecipePreview, added: PreviewStep["add"], step: GuideStep | null, state: ItemState): string[] {
  const combo = comboFor(ctx.cat, ctx.itemClass, preview.base)!;
  const out: string[] = [];
  for (const line of added ?? []) {
    if ("runeMod" in line) {
      const rune = ctx.data.runeMods[line.runeMod];
      const socket = line.runeMod.startsWith("Decay") ? "katlas-gloom" : "kolrs-hunt";
      if (!rune || rune.level > preview.ilvl) out.push(`rune mod ${line.runeMod} unknown or above ilvl ${preview.ilvl}`);
      if (!state.augments.includes(socket)) out.push(`rune mod ${line.runeMod} without ${socket} socketed`);
    }
    if (!("mod" in line)) continue;
    const mod = ctx.cat.mods[line.mod];
    if (!mod) {
      out.push(`unknown modifier ${line.mod}`);
      continue;
    }
    if (line.origin === "crafted") {
      const problem = step ? craftedProblem(ctx, line.mod, step) : "a crafted mod on the bought base";
      if (problem) out.push(problem);
      continue;
    }
    const pools = line.origin === "desecrated" ? [combo.desecrated, combo.prefix, combo.suffix] : [combo.prefix, combo.suffix];
    if (!inPools(pools, line.mod)) out.push(`${line.mod} cannot roll on ${preview.base}`);
    if (mod.level > preview.ilvl) out.push(`${line.mod} needs ilvl ${mod.level}, preview item is ${preview.ilvl}`);
  }
  return out;
}

const sideOf = (ctx: RuleCtx, { line }: StateLine): "prefix" | "suffix" =>
  "mod" in line ? ctx.cat.mods[line.mod]!.side : "runeMod" in line ? ctx.data.runeMods[line.runeMod]!.side : "junk" in line ? line.junk : line.hidden;

const isDesecrated = ({ line }: StateLine): boolean => "hidden" in line || ("origin" in line && line.origin === "desecrated");
const isCrafted = ({ line }: StateLine): boolean => "origin" in line && line.origin === "crafted";

/** Affix limits and the one-of-a-kind slots (crafted, desecrated, fractured, mod group). */
export function limitProblems(ctx: RuleCtx, state: ItemState): string[] {
  const out: string[] = [];
  const cap = state.rarity === "Normal" ? 0 : state.rarity === "Magic" ? 1 : ctx.itemClass === "Jewels" ? 2 : 3;
  for (const side of ["prefix", "suffix"] as const) {
    const n = state.lines.filter((l) => sideOf(ctx, l) === side).length;
    if (n > cap) out.push(`${n} ${side}es on a ${state.rarity} ${ctx.itemClass}`);
  }
  const crafted = state.lines.filter(isCrafted).length;
  if (crafted > (state.augments.includes("astrids-creativity") ? 2 : 1)) out.push(`${crafted} crafted modifiers`);
  // the Omen of Putrefaction is the one way to hold more than one desecrated modifier
  if (!state.corrupted && state.lines.filter(isDesecrated).length > 1) out.push("more than one desecrated modifier");
  // Forgemarks are placed in any number and revealed by one reforge; a Fracturing Orb locks just one
  const fracturedCap = ctx.recipe.materials.some((m) => FORGEMARKS.has(m.material.id)) ? 2 : 1;
  if (state.lines.filter((l) => l.fractured).length > fracturedCap) out.push(`more than ${fracturedCap} fractured modifier(s)`);
  const groups = state.lines.flatMap((l) => ("mod" in l.line ? ctx.cat.mods[l.line.mod]!.groups : []));
  const twice = groups.filter((g, i) => groups.indexOf(g) !== i);
  if (twice.length > 0) out.push(`two modifiers of the group ${twice.join(", ")}`);
  return out;
}

const QUALITY_MATS = /scrap|whetstone|etcher|catalyst|infuser|catalysing/;

/** Essence of the Breach is the one essence whose modifier arrives Fractured (item text since 1.0.0). */
const essenceFractures = (delta: PreviewStep, mats: readonly string[]): boolean =>
  delta.fracture === "EssenceBreach" && mats.includes("essence-of-the-breach");

/** Each change must be something the guide step it is pinned to can actually do. */
export function stepProblems(step: GuideStep, delta: PreviewStep, before: ItemState, after: ItemState): string[] {
  const mats = matIds(step);
  const out: string[] = [];
  const has = (re: RegExp): boolean => mats.some((m) => re.test(m));
  const reveals = (delta.remove ?? []).some((id) => before.lines.some((l) => l.line.id === id && "hidden" in l.line));
  const sockets = /rune|socket|gloom|astrid/i.test(step.do);
  // some steps name their catalyst or infuser only in the text, not in `mats`
  const named = /catalys|quality|infuser/i.test(step.do);
  const changes = delta.add || delta.remove || delta.fracture || delta.quality !== undefined || delta.augments || delta.sockets !== undefined;
  if (changes && mats.length === 0 && !reveals && !sockets && !named) out.push("changes the item but the step uses no material");
  if (RANK[after.rarity] < RANK[before.rarity]) out.push(`rarity goes down: ${before.rarity} → ${after.rarity}`);
  const byEssence = essenceFractures(delta, mats);
  if (delta.fracture && !byEssence && !has(/fracturing-orb/)) out.push("fractures without a Fracturing Orb");
  if (delta.fracture && !byEssence && before.lines.length + (delta.add?.length ?? 0) < 4) out.push("fractures an item with fewer than 4 modifiers");
  const addsFractured = (delta.add ?? []).some((line) => "origin" in line && line.origin === "fractured");
  if (addsFractured && !mats.some((m) => FRACTURED_LINE_SOURCES.has(m))) out.push("adds a fractured modifier with no currency that can create one");
  if (delta.corrupt && !has(/putrefaction|vaal/)) out.push("corrupts without a corrupting material");
  if (delta.catalyst && !mats.includes(delta.catalyst) && !named) out.push(`quality from ${delta.catalyst}, which the step does not use`);
  if (delta.quality !== undefined && !has(QUALITY_MATS) && !named) out.push("changes quality without a quality material");
  if ((delta.sockets !== undefined || delta.augments) && !sockets && !has(/artificers|rune|gloom|astrid|hunt/)) out.push("sockets without a socketing step");
  if (delta.sanctify && !mats.includes("omen-of-sanctification")) out.push("sanctifies without the omen");
  return out;
}

const template = (s: string): string => s.replace(/ \(Local\)$/, "").replace(/\+?\(-?[\d.]+-[\d.]+\)|\+?\d+(\.\d+)?/g, "#").toLowerCase();

/** Best roll of each "#" in a catalog line: "(21-24) to (32-37)" → [24, 37]. */
const rolls = (line: string): number[] => [...line.matchAll(/\((?:[\d.]+)-([\d.]+)\)|(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1] ?? m[2]));
const average = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;

interface TextLine {
  text: string;
  origin: string;
}

function textLines(ctx: RuleCtx, base: string, state: ItemState): TextLine[] {
  const implicits = ctx.cat.bases[base]!.implicits.map((text) => ({ text, origin: "implicit" }));
  const mods = state.lines.flatMap((l) => {
    const text = "mod" in l.line ? ctx.cat.mods[l.line.mod]!.text : "runeMod" in l.line ? ctx.data.runeMods[l.line.runeMod]!.text : null;
    if (text === null) return [];
    const origin = l.fractured ? "fractured" : "origin" in l.line ? (l.line.origin ?? "explicit") : "explicit";
    const shown = shownText(ctx.cat, state, l.line, text);
    return shown.split("\n").map((t) => ({ text: t, origin }));
  });
  return [...implicits, ...mods];
}

function elementalResistance(lines: readonly TextLine[]): number {
  return lines.reduce((sum, { text }) => {
    const value = rolls(text)[0] ?? 0;
    if (/to all Elemental Resistances$/.test(text)) return sum + value * 3;
    if (/to (Fire|Cold|Lightning)( and Chaos)? Resistances?$/.test(text)) return sum + value;
    return sum;
  }, 0);
}

function meets(lines: readonly TextLine[], stat: RecipeStatSpec): boolean {
  if (stat.text === "+#% total Elemental Resistance") return elementalResistance(lines) >= (stat.min ?? 0);
  const group = stat.group === "explicit" || stat.group === "pseudo" ? undefined : stat.group;
  const matching = lines.filter((l) => template(l.text) === template(stat.text) && (!group || l.origin === group));
  if (matching.length === 0) return false;
  return matching.reduce((sum, l) => sum + average(rolls(l.text).length ? rolls(l.text) : [0]), 0) >= (stat.min ?? 0);
}

/** Tier-1 stats of a leg the item does not reach (pdps / ES / armour totals are not derivable here). */
export function legProblems(ctx: RuleCtx, base: string, leg: RecipeLegSpec, state: ItemState): string[] {
  const lines = textLines(ctx, base, state);
  return leg.stats
    .filter((s) => (s.tier ?? 1) === 1 && !/Modifiers$/.test(s.text))
    .filter((s) => !meets(lines, s))
    .map((s) => `missing "${s.text}"${s.min === undefined ? "" : ` ≥ ${s.min}`}${s.group ? ` [${s.group}]` : ""}`);
}

const CATEGORY_CLASS: Readonly<Record<string, string>> = {
  "weapon.bow": "Bows",
  "weapon.wand": "Wands",
  "weapon.warstaff": "Quarterstaves",
  "weapon.spear": "Spears",
  "weapon.twosword": "Two Hand Swords",
  "weapon.crossbow": "Crossbows",
  "weapon.dagger": "Daggers",
  "weapon.staff": "Staves",
  "weapon.sceptre": "Sceptres",
  "armour.focus": "Foci",
  "armour.boots": "Boots",
  "armour.chest": "Body Armours",
  "armour.gloves": "Gloves",
  "armour.helmet": "Helmets",
  "armour.quiver": "Quivers",
  "accessory.ring": "Rings",
  "accessory.amulet": "Amulets",
  "accessory.belt": "Belts",
};

/** The preview's base item must be the thing the recipe's base leg tells you to buy. */
export function baseProblems(ctx: RuleCtx, preview: RecipePreview, start: ItemState): string[] {
  const leg = ctx.recipe.base;
  const out: string[] = [];
  const dropLevel = ctx.data.bases[preview.base]!.dropLevel;
  if (preview.ilvl < dropLevel) out.push(`ilvl ${preview.ilvl} below the base's drop level ${dropLevel}`);
  if (leg.type && leg.type !== preview.base) out.push(`base ${preview.base}, recipe buys ${leg.type}`);
  if (leg.category && CATEGORY_CLASS[leg.category] !== ctx.itemClass) out.push(`base class ${ctx.itemClass}, recipe searches ${leg.category}`);
  if (leg.ilvlMin && preview.ilvl < leg.ilvlMin) out.push(`ilvl ${preview.ilvl} below the recipe's ${leg.ilvlMin}`);
  if (leg.ilvlMax && preview.ilvl > leg.ilvlMax) out.push(`ilvl ${preview.ilvl} above the recipe's ${leg.ilvlMax}`);
  if (leg.rarity && leg.rarity !== start.rarity.toLowerCase()) out.push(`starts ${start.rarity}, recipe buys ${leg.rarity}`);
  return [...out, ...legProblems(ctx, preview.base, leg, start)];
}
