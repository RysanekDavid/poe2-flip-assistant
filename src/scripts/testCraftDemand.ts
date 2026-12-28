/* craftDemand: reading a worn item, matching it to a recipe's result, the weighted shares, and the
 * committed file against today's recipes. Pure — no DB, no network. */
import { aggregateDemand, type WornCharacter } from "../core/craftDemand/aggregate";
import { hotClasses, hotInfo, HOT_SHARE } from "../core/craftDemand/hot";
import { demandFor, loadCraftDemand, specDigest } from "../core/craftDemand/load";
import { modKey, readWornItem, wearsResult, type RawItem, type WornItem } from "../core/craftDemand/wornItem";
import { RECIPES, type RecipeLegSpec } from "../core/craftRecipes";

let fail = 0;
const ok = (name: string, cond: boolean, extra = ""): void => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fail++;
};

const BOW: RawItem = {
  baseType: "Warmonger Bow",
  rarity: "Rare",
  slot: 7,
  explicitMods: ["160% increased [Physical] Damage", "Adds 20 to 40 [Physical|Physical] Damage"],
  desecratedMods: ["15% increased [Attack] Speed"],
  craftedMods: ["+2 to Level of all [Attack|Attack] Skills"],
  properties: [{ name: "Ezomyte Bow" }, { name: "[Physical] Damage", values: [["200-400", 1]] }, { name: "Attacks per Second", values: [["1.50", 1]] }],
};
const RING: RawItem = {
  baseType: "Prismatic Ring",
  rarity: "Rare",
  slot: 8,
  implicitMods: ["+8% to all [Resistances|Elemental Resistances]"],
  explicitMods: ["+30% to [Resistances|Fire Resistance]", "+20% to Fire and [Cold|Cold] Resistances", "15% increased [ItemRarity|Rarity of Items] found"],
  craftedMods: ["12% increased Rarity of Items found"],
  properties: [{ name: "[Ring]" }],
};
const must = (raw: RawItem, jewel = false): WornItem => {
  const item = readWornItem(raw, jewel);
  if (!item) throw new Error(`${raw.baseType} was not read`);
  return item;
};
const leg = (over: Partial<RecipeLegSpec>): RecipeLegSpec => ({ label: "", note: "", stats: [], ...over });

function itemCases(): void {
  const bow = must(BOW);
  ok("a runeforged variant keeps its class", bow.category === "weapon.bow", bow.category);
  ok("physical DPS is average hit × attack speed", bow.pdps === 450, String(bow.pdps));
  ok("trade2 '(Local)' and '+' do not split a modifier", modKey("#% increased Attack Speed (Local)") === modKey("15% increased [Attack] Speed"));
  ok("'Adds 20 to 40' reads as its average", bow.mods.get("adds # to # physical damage") === 30);
  ok("crafted and desecrated modifiers count", bow.mods.get("# to level of all attack skills") === 2 && bow.mods.get("#% increased attack speed") === 15);
  const ring = must(RING);
  ok("the same line from two modifiers adds up", ring.mods.get("#% increased rarity of items found") === 27);
  ok("total resistance: all ×3, two elements ×2, implicit included", ring.totalEleRes === 8 * 3 + 30 + 20 * 2, String(ring.totalEleRes));
  ok("an implicit is not a crafted modifier", !ring.mods.has("#% to all elemental resistances"));
  ok("uniques and unknown classes are skipped", readWornItem({ ...BOW, rarity: "Unique" }) === null && readWornItem({ ...BOW, properties: [{ name: "Trap" }] }) === null);
  ok("a jewel is a jewel whatever its first line says", must({ ...RING, baseType: "Emerald" }, true).category === "jewel");
}

function matchCases(): void {
  const bow = must(BOW);
  const phys = leg({ category: "weapon.bow", pdpsMin: 360, stats: [{ text: "#% increased Physical Damage", min: 155 }] });
  ok("a bow over every floor matches", wearsResult(phys, bow));
  ok("DPS floor", !wearsResult({ ...phys, pdpsMin: 451 }, bow));
  ok("tier 1 minimum", !wearsResult({ ...phys, stats: [{ text: "#% increased Physical Damage", min: 161 }] }, bow));
  ok("a missing tier 1 modifier fails, a missing tier 2 one does not",
    !wearsResult({ ...phys, stats: [{ text: "# to maximum Life" }] }, bow) && wearsResult({ ...phys, stats: [{ text: "# to maximum Life", tier: 2 }] }, bow));
  ok("another class fails", !wearsResult({ ...phys, category: "weapon.crossbow" }, bow));
  ok("a named base beats the class", !wearsResult({ ...phys, type: "Guardian Bow" }, bow) && wearsResult({ ...phys, type: "Warmonger Bow", category: undefined }, bow));
  ok("total resistance floor", wearsResult(leg({ category: "accessory.ring", stats: [{ text: "+#% total Elemental Resistance", min: 94, group: "pseudo" }] }), must(RING)));
}

function shareCases(): void {
  const bow = must(BOW);
  const cast = (ascendancy: string, n: number, armed: number): WornCharacter[] =>
    Array.from({ length: n }, (_, i) => ({ ascendancy, items: i < armed ? [bow, bow] : [] }));
  const input = {
    meta: { source: "test", league: "test", from: "", to: "", minLevel: 90, population: 1000 },
    characters: [...cast("Deadeye", 40, 20), ...cast("Titan", 60, 3), ...cast("Rare One", 10, 10)],
    population: new Map([["Deadeye", 100], ["Titan", 800], ["Rare One", 100]]),
    recipes: [{ key: "bow", result: leg({ category: "weapon.bow" }) }],
    digest: specDigest,
  };
  const file = aggregateDemand(input);
  const demand = file.recipes.bow;
  ok("two copies on one character count once", demand?.byAscendancy.Deadeye?.n === 20 && demand.byAscendancy.Deadeye.share === 50);
  ok("the total is weighted by how many play each class", demand?.share === 19, String(demand?.share)); // 50% of 100 + 5% of 800 + 100% of 100
  ok("a class with under 30 characters has no share", demand?.byAscendancy["Rare One"] === undefined && !file.ascendancies.some((a) => a.name === "Rare One"));
  ok("hot is the hottest classes at or over the threshold", hotClasses(demand ?? null).join() === "Deadeye", `${HOT_SHARE}%`);
  let threw = false;
  try {
    aggregateDemand({ ...input, population: new Map([["Deadeye", 100]]) });
  } catch {
    threw = true;
  }
  ok("a class missing from the ladder stops the build", threw);
}

function committedFile(): void {
  const file = loadCraftDemand();
  const stale = RECIPES.filter((r) => demandFor(r, file) === null).map((r) => r.key);
  ok("every recipe was counted for its current result (else: npm run craft:demand -- \"<export folder>\" \"<league>\")", stale.length === 0, stale.join(", "));
  const known = new Set(RECIPES.map((r) => r.key));
  ok("no share is left from a removed recipe", Object.keys(file.recipes).every((k) => known.has(k)));
  ok("every class shown has an ascendancy sample", hotInfo(file).classes.length >= 20, String(hotInfo(file).classes.length));
  const first = RECIPES[0];
  if (!first) throw new Error("no recipes");
  const changed = { ...first, result: { ...first.result, pdpsMin: 9999 } };
  ok("a changed result drops its old share, a changed note does not",
    demandFor(changed, file) === null && demandFor({ ...first, result: { ...first.result, note: "x", label: "y" } }, file) !== null);
}

itemCases();
matchCases();
shareCases();
committedFile();
console.log(fail === 0 ? "\nALL PASS" : `\n${fail} FAILED`);
process.exit(fail === 0 ? 0 : 1);
