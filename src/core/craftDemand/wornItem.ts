import type { RecipeLegSpec } from "../craftRecipes";

/** A worn item reduced to what a recipe's result leg can ask for, and the test of one against the other (pure). */

/** The build export's item, as far as it is read here. Extra fields (names, links) are never touched. */
export interface RawItem {
  baseType: string;
  rarity: string;
  slot: number;
  explicitMods?: string[];
  implicitMods?: string[];
  craftedMods?: string[];
  desecratedMods?: string[];
  properties?: Array<{ name: string; values?: Array<[string, number]> }>;
}

export interface WornItem {
  category: string;
  base: string;
  mods: ReadonlyMap<string, number | null>; // modKey -> summed roll, null for a line without a number
  totalEleRes: number;
  pdps: number;
  es: number;
  ev: number;
  ar: number;
}

/** Item class line -> trade2 category. Classes no recipe or slot list covers map to nothing. */
const CATEGORY: Readonly<Record<string, string>> = {
  Amulet: "accessory.amulet", Ring: "accessory.ring", Belt: "accessory.belt",
  Helmet: "armour.helmet", "Body Armour": "armour.chest", Gloves: "armour.gloves", Boots: "armour.boots",
  Quiver: "armour.quiver", Focus: "armour.focus", Buckler: "armour.buckler",
  "Tower Shield": "armour.shield", "Crest Shield": "armour.shield", Targe: "armour.shield",
  Bow: "weapon.bow", Crossbow: "weapon.crossbow", Wand: "weapon.wand", Staff: "weapon.staff", Sceptre: "weapon.sceptre",
  Quarterstaff: "weapon.warstaff", Spear: "weapon.spear", Talisman: "weapon.talisman", Dagger: "weapon.dagger",
  "One Hand Mace": "weapon.onemace", "Two Hand Mace": "weapon.twomace", "One Hand Sword": "weapon.onesword", "Two Hand Sword": "weapon.twosword",
};

const NUMBER = /\d+(?:\.\d+)?/g;
/** Runeforged and faction variants share their class: "Vaal Gloves" are gloves. */
const VARIANT = /^(Ezomyte|Vaal|Kalguuran|Socketless) /;

/** "[Physical|Physical] Damage" -> "Physical Damage". */
const plain = (text: string): string => text.replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, "$1").replace(/\s+/g, " ").trim();

/** One spelling for a modifier in the export and in a recipe's trade2 template. */
export const modKey = (text: string): string => plain(text).replace(" (Local)", "").replace(NUMBER, "#").replaceAll("+", "").toLowerCase();

/** "Adds 10 to 20" reads as 15, everything else as its first number; null when it has none. */
function rollOf(text: string): number | null {
  const nums = (plain(text).match(NUMBER) ?? []).map(Number);
  const first = nums[0];
  if (first === undefined) return null;
  const second = nums[1];
  return second !== undefined && modKey(text).includes("# to #") ? (first + second) / 2 : first;
}

const ELEMENTS = /fire|cold|lightning/g;
function eleResOf(key: string, value: number): number {
  const m = /^#% to (.+) resistances?$/.exec(key);
  if (!m?.[1]) return 0;
  return m[1] === "all elemental" ? value * 3 : value * (m[1].match(ELEMENTS)?.length ?? 0);
}

function readMods(raw: RawItem): Pick<WornItem, "mods" | "totalEleRes"> {
  const mods = new Map<string, number | null>();
  const own = [...(raw.explicitMods ?? []), ...(raw.craftedMods ?? []), ...(raw.desecratedMods ?? [])];
  for (const text of own) {
    const value = rollOf(text);
    const seen = mods.get(modKey(text)) ?? null;
    // the same line from two modifiers adds up, as it does in the game's own tooltip
    mods.set(modKey(text), value === null ? seen : (seen ?? 0) + value);
  }
  // an implicit comes with the base: it counts toward a resistance total, not as a crafted modifier
  const totalEleRes = [...own, ...(raw.implicitMods ?? [])].reduce((s, text) => s + eleResOf(modKey(text), rollOf(text) ?? 0), 0);
  return { mods, totalEleRes };
}

/** Null for anything that is not a rare item of a known class (`jewel`: any rare jewel). */
export function readWornItem(raw: RawItem, jewel = false): WornItem | null {
  if (raw.rarity !== "Rare") return null;
  const kind = plain(raw.properties?.[0]?.name ?? "").replace(VARIANT, "");
  const category = jewel ? "jewel" : CATEGORY[kind];
  if (!category) return null;
  const props = new Map((raw.properties ?? []).map((p) => [plain(p.name), p.values?.[0]?.[0] ?? ""]));
  const num = (name: string): number => Number((props.get(name) ?? "").replace(/[^\d.]/g, "")) || 0;
  const hit = /^(\d+)-(\d+)$/.exec(props.get("Physical Damage") ?? "");
  return {
    category,
    base: raw.baseType,
    ...readMods(raw),
    pdps: hit ? ((Number(hit[1]) + Number(hit[2])) / 2) * num("Attacks per Second") : 0,
    es: num("Energy Shield"),
    ev: num("Evasion Rating"),
    ar: num("Armour"),
  };
}

const TOTAL_ELE_RES = modKey("+#% total Elemental Resistance");

/**
 * Is this the kind of item the recipe sells? Its class or base, its defence and DPS floors and its
 * defining (tier 1) modifiers. Support modifiers, item level and how a modifier got there are left
 * out: they say what a copy costs, not whether players want one.
 */
export function wearsResult(spec: RecipeLegSpec, item: WornItem): boolean {
  if (spec.type ? item.base !== spec.type : item.category !== spec.category) return false;
  if (item.pdps < (spec.pdpsMin ?? 0) || item.es < (spec.esMin ?? 0)) return false;
  if (item.ev < (spec.evMin ?? 0) || item.ar < (spec.arMin ?? 0)) return false;
  return spec.stats.every((s) => {
    if (s.tier === 2) return true;
    const key = modKey(s.text);
    if (key === TOTAL_ELE_RES) return item.totalEleRes >= (s.min ?? 0);
    const roll = item.mods.get(key);
    return roll !== undefined && (s.min === undefined || (roll ?? 0) >= s.min);
  });
}
