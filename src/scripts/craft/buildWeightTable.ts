/* Turns a local copy of the community weight sheet (CSV tabs WEIGHTS, ILVLS, IDS) into the private
 * table the craft engine reads. The output holds third-party numbers: write it OUTSIDE the repository.
 * Run: npm run craft:build-weights -- --csv <dir> --out <file> --class "Bows=BOW" [--class "Two Hand Swords=TWO HAND MACE*"]
 * A trailing * marks a stand-in base: the sheet has no such class, so every number is "inferred". */
import { readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { loadCraftCatalog, type CatalogCombo, type CraftCatalog } from "../../core/tools/craftmoves/catalog";
import { parseWeightTable, WEIGHT_TABLE_VERSION, type WeightTable } from "../../core/craft/engine/weights";

type Row = readonly string[];
interface SheetTier {
  modId: string;
  level: number;
  weight: number;
}
interface SheetFamily {
  side: string;
  /** T1 first, as the sheet lists them. */
  tiers: SheetTier[];
}
type ModRow = WeightTable["classes"][number]["mods"][string];

const FIRST_TIER = 3;
const SHEET_PATCH = "0.4";

function parseCsv(path: string): Row[] {
  return readFileSync(path, "utf8").split(/\r?\n/).filter(Boolean).map((line) => [...line.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => m[2] ?? m[1] ?? ""));
}

function sheetFamilies(dir: string, base: string): SheetFamily[] {
  const [weights, levels, ids] = ["weights", "ilvls", "ids"].map((t) => parseCsv(join(dir, `krakenbul_${t}.csv`))) as [Row[], Row[], Row[]];
  return weights.flatMap((row, i): SheetFamily[] => {
    if (row[0] !== base) return [];
    const [lv, id] = [levels[i]!, ids[i]!];
    if (lv[2] !== row[2] || id[2] !== row[2]) throw new Error(`the sheet's tabs disagree on row ${i + 1}`);
    const tiers = row.slice(FIRST_TIER, -1).flatMap((w, t) => (w === "" ? [] : [{ modId: id[FIRST_TIER + t]!, level: Number(lv[FIRST_TIER + t]), weight: Number(w) }]));
    return [{ side: row[1]!.toLowerCase(), tiers }];
  });
}

const bare = (id: string): string => id.replace(/_+$/, "");
/** "LocalAddedColdDamageTwoHand10__" -> "LocalAddedColdDamageTwoHand": the family a mod id belongs to. */
const stem = (id: string): string => bare(id).replace(/\d+$/, "");
/** The same modifier under the id it had before 1.0.0 (weapon-class spellings and renamed crit chance). */
const RENAMED: ReadonlyArray<[RegExp, string]> = [
  [/^LocalIncreasedCriticalStrikeChance$/, "LocalCriticalStrikeChance"],
  [/^GlobalMeleeSkillGemLevelWeapon$/, "GlobalMeleeSkillGemLevelTwoHandWeapon"],
  [/^WeaponElementalDamageOnTwohandWeapon$/, "WeaponElementalDamageOnTwohandWeapon"],
];
const oldStem = (id: string): string => RENAMED.reduce((s, [from, to]) => s.replace(from, to), stem(id));

function rowFor(modId: string, level: number, rankFromTop: number, family: SheetFamily | undefined, standIn: boolean, fallback: number): ModRow {
  if (!family) return { weight: fallback, inferred: true, note: "not in the sheet: median tier weight of its side" };
  const exact = family.tiers.find((t) => bare(t.modId) === bare(modId) && t.level === level);
  const sameLevel = family.tiers.find((t) => t.level === level);
  const hit = exact ?? sameLevel ?? family.tiers[Math.min(rankFromTop, family.tiers.length - 1)]!;
  if (standIn) return { weight: hit.weight, inferred: true, note: "copied from a similar weapon class" };
  if (exact) return { weight: hit.weight, inferred: false };
  return { weight: hit.weight, inferred: true, note: sameLevel ? "same modifier and level, renamed since the sheet" : "same tier rank, level changed since the sheet" };
}

const median = (list: number[]): number => list.sort((a, b) => a - b)[Math.floor(list.length / 2)]!;

function classRows(cat: CraftCatalog, combo: CatalogCombo, families: SheetFamily[], standIn: boolean): Record<string, ModRow> {
  const out: Record<string, ModRow> = {};
  for (const side of ["prefix", "suffix"] as const) {
    const fallback = median(families.filter((f) => f.side === side).flatMap((f) => f.tiers.map((t) => t.weight)));
    for (const tiers of Object.values(combo[side])) {
      const sorted = Object.entries(tiers).sort((a, b) => b[1] - a[1]);
      const family = families.find((f) => f.side === side && f.tiers.some((t) => stem(t.modId) === oldStem(sorted[0]![0])));
      sorted.forEach(([modId, level], rank) => (out[modId] = rowFor(modId, level, rank, family, standIn, fallback)));
    }
  }
  if (Object.keys(out).some((id) => !cat.mods[id])) throw new Error("the catalog lists a tier it has no mod for");
  return out;
}

function args(): { csv: string; out: string; classes: Array<{ itemClass: string; base: string; standIn: boolean }> } {
  const list = process.argv.slice(2);
  const all = (flag: string): string[] => list.flatMap((a, i) => (a === flag && list[i + 1] ? [list[i + 1]!] : []));
  const [csv, out, classes] = [all("--csv")[0], all("--out")[0], all("--class")];
  if (!csv || !out || classes.length === 0) throw new Error('usage: --csv <dir> --out <file> --class "Bows=BOW"');
  const inside = relative(process.cwd(), resolve(out));
  if (!inside.startsWith("..") && !/^[A-Za-z]:/.test(inside)) throw new Error("--out must be outside the repository: the weights are third-party data without a settled licence");
  return { csv, out, classes: classes.map((c) => ({ itemClass: c.split("=")[0]!, base: c.split("=")[1]!.replace(/\*$/, ""), standIn: c.endsWith("*") })) };
}

function main(): void {
  const { csv, out, classes } = args();
  const cat = loadCraftCatalog();
  const table = parseWeightTable({
    schemaVersion: WEIGHT_TABLE_VERSION,
    kind: "measured",
    source: "Krakenbul / Prohibited Library community sheet, public copy of the 0.4 version",
    sourceDate: SHEET_PATCH,
    licence: "unsettled: private use only, do not publish or deploy",
    classes: classes.map(({ itemClass, base, standIn }) => {
      const families = sheetFamilies(csv, base);
      if (families.length === 0) throw new Error(`the sheet has no rows for ${base}`);
      const mods = Object.assign({}, ...Object.values(cat.classes[itemClass] ?? {}).map((combo) => classRows(cat, combo, families, standIn))) as Record<string, ModRow>;
      return { itemClass, patch: standIn ? `${SHEET_PATCH} (${base})` : SHEET_PATCH, mods };
    }),
  });
  writeFileSync(out, `${JSON.stringify(table, null, 2)}\n`);
  for (const c of table.classes) {
    const rows = Object.values(c.mods);
    console.log(`${c.itemClass}: ${rows.length} tiers, ${rows.filter((r) => r.inferred).length} inferred`);
  }
}

main();
