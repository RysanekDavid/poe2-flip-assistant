import type { ItemView, ItemViewLine, ItemViewProperty, ResolvedPreview } from "../itemView";
import { comboFor, type CatalogCombo, type CraftCatalog } from "../tools/craftmoves/catalog";
import { catalystById, matchesCatalyst } from "../tools/planner/catalystTags";
import { HAND_AUGMENT_TEXT } from "./handText";
import type { PreviewData } from "./previewData";
import type { PreviewLine, RecipePreview } from "./schema";
import { stateChain, type ItemState, type StateLine } from "./state";

/**
 * Turns a recipe's preview deltas into the item views the UI draws: modifier text, roll ranges and
 * tiers come from the craft catalog, base properties and rune effects from preview-data.json.
 * Server-side only — the catalog never ships to the browser.
 */

const JUNK_TEXT = "any other modifier";
const HIDDEN_TEXT = "Unrevealed Desecrated modifier";
const ARMOUR_CLASSES = ["Helmets", "Body Armours", "Gloves", "Boots", "Tower Shields", "Bucklers", "Targes", "Crest Shields", "Foci"];
const CASTER_CLASSES = ["Wands", "Staves"];

interface Ctx {
  cat: CraftCatalog;
  data: PreviewData;
  preview: RecipePreview;
  itemClass: string;
  combo: CatalogCombo;
  implicits: string[];
  properties: ItemViewProperty[];
}

/** Rank inside the family on this base, counting up from the lowest tier (the game's numbering). */
export function tierOn(combo: CatalogCombo, modId: string): { rank: number; of: number } | null {
  for (const pool of [combo.prefix, combo.suffix, combo.desecrated]) {
    for (const tiers of Object.values(pool)) {
      if (!(modId in tiers)) continue;
      const ordered = Object.entries(tiers).sort((a, b) => a[1] - b[1]);
      return ordered.length > 1 ? { rank: ordered.findIndex(([id]) => id === modId) + 1, of: ordered.length } : null;
    }
  }
  return null;
}

/** A modifier's text as the item shows it: catalyst quality raises the numbers of the mods whose
 *  catalog tags it matches (rounded down, as the tooltip shows). */
export function shownText(cat: CraftCatalog, state: ItemState, line: PreviewLine, text: string): string {
  if (!state.catalyst || !("mod" in line)) return text;
  if (!matchesCatalyst(catalystById(state.catalyst), cat.mods[line.mod]!.tags)) return text;
  return text.replace(/\d+(\.\d+)?/g, (n) => String(Math.floor((Number(n) * (100 + state.quality)) / 100)));
}

function catalogLine(ctx: Ctx, line: PreviewLine, key: string): Omit<ItemViewLine, "key" | "origin"> {
  if ("junk" in line) return { side: line.junk, text: JUNK_TEXT, tier: null, target: false };
  if ("hidden" in line) return { side: line.hidden, text: HIDDEN_TEXT, tier: null, target: false };
  if ("runeMod" in line) {
    const rune = ctx.data.runeMods[line.runeMod];
    if (!rune) throw new Error(`${key}: rune modifier ${line.runeMod} is not in preview-data.json — npm run build:preview-data`);
    return { side: rune.side, text: rune.text, tier: null, target: line.target ?? false };
  }
  const mod = ctx.cat.mods[line.mod];
  if (!mod) throw new Error(`${key}: modifier ${line.mod} is not in the craft catalog`);
  return { side: mod.side, text: mod.text, tier: tierOn(ctx.combo, line.mod), target: line.target ?? false };
}

function viewLine(ctx: Ctx, state: ItemState, { line, fractured }: StateLine, key: string): ItemViewLine {
  const base = catalogLine(ctx, line, key);
  const origin: ItemViewLine["origin"] =
    "junk" in line ? (fractured ? "fractured" : "junk") : "hidden" in line ? "hidden" : fractured ? "fractured" : "origin" in line ? (line.origin ?? "explicit") : "explicit";
  return { key: line.id, origin, ...base, text: shownText(ctx.cat, state, line, base.text) };
}

function augmentText(ctx: Ctx, id: string): string {
  const effect = ctx.data.augments[id];
  const text = effect
    ? ARMOUR_CLASSES.includes(ctx.itemClass)
      ? effect.armour
      : CASTER_CLASSES.includes(ctx.itemClass)
        ? effect.caster
        : effect.martial
    : HAND_AUGMENT_TEXT[id];
  if (!text) throw new Error(`augment ${id}: no effect text — npm run build:preview-data`);
  return text;
}

function openSlots(ctx: Ctx, state: ItemState, lines: ItemViewLine[]): ItemView["open"] {
  if (state.rarity === "Normal" || state.corrupted) return null;
  const cap = state.rarity === "Magic" ? 1 : ctx.itemClass === "Jewels" ? 2 : 3;
  const used = (side: "prefix" | "suffix"): number => lines.filter((l) => l.side === side).length;
  return { prefix: Math.max(0, cap - used("prefix")), suffix: Math.max(0, cap - used("suffix")) };
}

function catalystNote(state: ItemState): string | null {
  if (!state.catalyst) return null;
  const tag = catalystById(state.catalyst).tags[0] ?? "";
  return `${tag.charAt(0).toUpperCase()}${tag.slice(1)} modifiers`;
}

function view(ctx: Ctx, state: ItemState, key: string): ItemView {
  const lines = state.lines.map((l) => viewLine(ctx, state, l, key));
  return {
    name: null,
    baseName: ctx.preview.base,
    itemClass: ctx.itemClass,
    rarity: state.rarity,
    ilvl: ctx.preview.ilvl,
    properties: ctx.properties,
    quality: state.quality,
    qualityNote: catalystNote(state),
    sockets: state.sockets,
    augments: state.augments.map((a) => augmentText(ctx, a)),
    implicits: ctx.implicits,
    lines,
    open: openSlots(ctx, state, lines),
    corrupted: state.corrupted,
    sanctified: state.sanctified,
  };
}

function context(cat: CraftCatalog, data: PreviewData, preview: RecipePreview, key: string): Ctx {
  const base = cat.bases[preview.base];
  if (!base) throw new Error(`${key}: base "${preview.base}" is not in the craft catalog`);
  const combo = comboFor(cat, base.itemClass, preview.base);
  if (!combo) throw new Error(`${key}: no modifier pool for ${preview.base}`);
  const props = data.bases[preview.base];
  if (!props) throw new Error(`${key}: ${preview.base} is not in preview-data.json — npm run build:preview-data`);
  // the numbers are the base's own, before any modifier — say so, the game's tooltip shows totals
  const properties = props.properties.map((p) => (p.label === "Requires" ? p : { ...p, label: `Base ${p.label}` }));
  return { cat, data, preview, itemClass: base.itemClass, combo, implicits: base.implicits, properties };
}

export function resolvePreview(cat: CraftCatalog, data: PreviewData, preview: RecipePreview, key: string, exampleBase: boolean): ResolvedPreview {
  const ctx = context(cat, data, preview, key);
  const chain = stateChain(preview, key);
  const base = view(ctx, chain.start, key);
  const steps = chain.steps.map((s) => ({
    step: s.step,
    kind: s.kind,
    after: view(ctx, s.after, key),
    miss: s.miss ? view(ctx, s.miss, key) : null,
    missPath: s.missPath.map((m) => ({ step: m.step, item: view(ctx, m.state, key) })),
  }));
  return { base, exampleBase, steps, finished: view(ctx, chain.finished, key) };
}
