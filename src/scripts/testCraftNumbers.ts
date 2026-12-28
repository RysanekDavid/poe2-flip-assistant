/*
 * Every number a recipe quotes and every result threshold it searches must still exist in the game:
 * essence values against the cited essence table, other ranges against the craft catalog's modifiers
 * for the recipe's item class, and each searched minimum against what the craft can reach.
 */
import assert from "node:assert/strict";
import { ESSENCE_FACTS } from "./craftEssenceFacts";
import { RECIPES, type CraftRecipe } from "../core/craftRecipes";
import { loadCraftCatalog } from "../core/tools/craftmoves/catalog";
import { cleanTemplate, loadSnapshot } from "./repoe/snapshot";

const cat = loadCraftCatalog();

/** Gloves runes that open a modifier set the slim craft catalog leaves out. */
const RUNE_TAG: Record<string, string> = { "katlas-gloom": "decay", "kolrs-hunt": "marksman" };

const repoeMods = loadSnapshot().repoe.mods;

function runeLines(ids: readonly string[]): Line[] {
  const tags = new Set(ids.flatMap((id) => RUNE_TAG[id] ?? []));
  return Object.values(repoeMods)
    .filter((m) => m.spawn_weights.some((w) => w.weight > 0 && tags.has(w.tag)))
    .flatMap((m) => cleanTemplate(m.text ?? "").split("\n").map((text) => ({ text, side: m.generation_type })));
}

const CATEGORY_CLASS: Record<string, string> = {
  "weapon.bow": "Bows", "weapon.warstaff": "Quarterstaves", "weapon.wand": "Wands", "weapon.spear": "Spears",
  "weapon.twosword": "Two Hand Swords", "weapon.crossbow": "Crossbows", "weapon.dagger": "Daggers", "weapon.staff": "Staves",
  "weapon.sceptre": "Sceptres", "armour.focus": "Foci",
  "armour.boots": "Boots", "armour.chest": "Body Armours", "armour.gloves": "Gloves", "armour.helmet": "Helmets",
  "armour.quiver": "Quivers", "accessory.ring": "Rings", "accessory.amulet": "Amulets", "accessory.belt": "Belts",
};

/** K4: the "+4" is the +3 mod shown through catalyst quality, claimed and not rollable. */
const UNROLLABLE_ON_PURPOSE = new Set(["amulet_plus4_breach_quality"]);

function classOf(r: CraftRecipe): string {
  const leg = r.result.type ?? r.result.category ?? r.base.type ?? r.base.category ?? "";
  const byCategory = CATEGORY_CLASS[leg];
  const cls = byCategory ?? cat.bases[leg]?.itemClass;
  assert.ok(cls, `${r.key}: no catalog class for "${leg}"`);
  return cls;
}

const dashes = (s: string): string => s.replace(/[–—]/g, "-");
/** Modifier lines with the roll numbers abstracted, for matching a trade stat text to a modifier. */
const shape = (line: string): string =>
  dashes(line).replace(/\(\d+-\d+\)|\d+(\.\d+)?/g, "#").replace(/[+]/g, "").replace(/ \(Local\)$/, "").trim().toLowerCase();
const maxRoll = (line: string): number => Math.max(0, ...[...dashes(line).matchAll(/\d+(\.\d+)?/g)].map((m) => Number(m[0])));

interface Line { text: string; side: string }

/** Every modifier line the class can carry: natural, desecrated, what the recipe's essences write. */
function classLines(r: CraftRecipe): Line[] {
  const cls = classOf(r);
  const combos = Object.values(cat.classes[cls] ?? {});
  const ids = new Set(combos.flatMap((c) => [c.prefix, c.suffix, c.desecrated].flatMap((pool) => Object.values(pool).flatMap((t) => Object.keys(t)))));
  const rolled = [...ids].flatMap((id) => cat.mods[id]!.text.split("\n").map((text) => ({ text, side: cat.mods[id]!.side })));
  const written = materialIds(r).flatMap((m) => ESSENCE_FACTS[m]?.[cls] ?? []).map((text) => ({ text, side: "written" }));
  const implicits = Object.values(cat.bases).filter((b) => b.itemClass === cls).flatMap((b) => b.implicits.flatMap((i) => i.split("\n")));
  return [...rolled, ...runeLines(materialIds(r)), ...written, ...implicits.map((text) => ({ text, side: "implicit" }))];
}

const steps = (r: CraftRecipe) => r.guide.phases.flatMap((p) => p.steps);
const materialIds = (r: CraftRecipe): string[] => [
  ...new Set([...r.materials.map((m) => m.material.id), ...steps(r).flatMap((s) => (s.mats ?? []).map((m) => m.id))]),
];
const needsFact = (id: string): boolean => /essence|alloy|liquid/.test(id) && !/omen/.test(id);

const RANGE = /(?:Adds )?\+?\(\d+-\d+\)%?(?: to \(\d+-\d+\))?/g;
const rangesIn = (text: string): string[] => [...dashes(text).matchAll(RANGE)].map((m) => m[0].replace(/^Adds |^\+/, ""));

function allStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => (k === "material" || k === "mats" ? [] : allStrings(v)));
  return [];
}

const recipeStrings = (r: CraftRecipe): string[] =>
  allStrings({ guide: r.guide, legs: [r.base.label, r.base.note, r.result.label, r.result.note], notes: r.materials.map((m) => m.note) });

/** Every essence a recipe names has a cited row for its class. */
function essenceRowsExist(r: CraftRecipe): string[] {
  const cls = classOf(r);
  return materialIds(r).filter(needsFact).filter((id) => !ESSENCE_FACTS[id]?.[cls]).map((id) => `${r.key}: no essence fact for ${id} on ${cls}`);
}

/** A material note describes what that material writes, so its ranges must be that row's. */
function essenceNotesMatch(r: CraftRecipe): string[] {
  const cls = classOf(r);
  return r.materials.filter((m) => needsFact(m.material.id)).flatMap((m) => {
    const facts = (ESSENCE_FACTS[m.material.id]?.[cls] ?? []).flatMap(rangesIn);
    return rangesIn(m.note ?? "").filter((x) => !facts.includes(x)).map((x) => `${r.key}: ${m.material.id} note says ${x}, the essence writes ${facts.join(" / ")}`);
  });
}

/** The same for a guide step's quoted essence text: the quote is what the game adds. */
function essenceQuotesMatch(r: CraftRecipe): string[] {
  const cls = classOf(r);
  return steps(r).flatMap((s) => {
    const ids = (s.mats ?? []).map((m) => m.id).filter(needsFact);
    if (ids.length === 0) return [];
    const facts = ids.flatMap((id) => ESSENCE_FACTS[id]?.[cls] ?? []).flatMap(rangesIn);
    const quoted = [...dashes(`${s.do} ${s.why ?? ""}`).matchAll(/'([^']*\(\d+-\d+\)[^']*)'/g)].flatMap((m) => rangesIn(m[1]!));
    return quoted.filter((x) => !facts.includes(x)).map((x) => `${r.key}: step "${s.do.slice(0, 40)}" quotes ${x}, the essence writes ${facts.join(" / ")}`);
  });
}

function rangesExist(r: CraftRecipe): string[] {
  const known = new Set(classLines(r).flatMap((l) => rangesIn(l.text)));
  const quoted = new Set(recipeStrings(r).flatMap(rangesIn));
  return [...quoted].filter((x) => !known.has(x)).map((x) => `${r.key}: no ${classOf(r)} modifier rolls ${x}`);
}

/** The most one item can show of an explicit stat: one prefix and one suffix of that shape. */
function reachable(lines: readonly Line[], stat: string): number {
  const want = shape(stat);
  const best = new Map<string, number>();
  for (const l of lines) {
    if (shape(l.text) !== want) continue;
    best.set(l.side, Math.max(best.get(l.side) ?? 0, maxRoll(l.text)));
  }
  const rolled = (best.get("prefix") ?? 0) + (best.get("suffix") ?? 0);
  return Math.max(rolled, best.get("written") ?? 0);
}

function thresholdsReachable(r: CraftRecipe): string[] {
  if (UNROLLABLE_ON_PURPOSE.has(r.key)) return [];
  const cls = classOf(r);
  const lines = classLines(r);
  return r.result.stats.flatMap((s) => {
    if (s.min === undefined || s.group === "pseudo") return [];
    const max = reachable(lines, s.text);
    if (s.min > max) return [`${r.key}: searches "${s.text}" >= ${s.min}, the class tops at ${max}`];
    // a tier-1 stat the recipe's essence writes is the guaranteed outcome: ask no more than the essence
    // gives on top of what the bought base is already required to carry
    const written = materialIds(r).flatMap((m) => ESSENCE_FACTS[m]?.[cls] ?? []).filter((t) => shape(t) === shape(s.text));
    const carried = r.base.stats.find((b) => shape(b.text) === shape(s.text))?.min ?? 0;
    const top = carried + Math.max(0, ...written.map(maxRoll));
    return s.tier === 1 && written.length > 0 && s.min > top ? [`${r.key}: searches "${s.text}" >= ${s.min}, its essence gives at most ${top}`] : [];
  });
}

const CHECKS = [essenceRowsExist, essenceNotesMatch, essenceQuotesMatch, rangesExist, thresholdsReachable];
const failures = CHECKS.flatMap((check) => RECIPES.flatMap(check));
assert.deepEqual(failures, [], `\n${failures.join("\n")}`);
console.log(`PASS  recipe numbers: ${RECIPES.length} recipes' essence values, quoted ranges and search thresholds exist in 1.0.0`);
