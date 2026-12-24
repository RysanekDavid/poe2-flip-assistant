/* RePoE sources → the slim per-version data update diffs compare (sources/gameData/slim.ts). */
import { z } from "zod/v3";
import { SLIM_SCHEMA_VERSION, type SlimBase, type SlimData, type SlimMod } from "../../sources/gameData/slim";
import { craftParts } from "../repoe/craftCatalog";
import { CRAFTABLE_CLASS_IDS, cleanTemplate, type Repoe } from "../repoe/snapshot";

/** Essence, alloy and liquid modifiers carry no spawn weight, so no item class lists them. */
export const CRAFTED_GROUP = "Essence, alloy & liquid modifiers";

const FLASK_CLASS_IDS = ["LifeFlask", "ManaFlask", "UtilityFlask"];
/** Traded materials → Patches tab group. Maps, quest items, gems and cosmetics are left out. */
const MATERIAL_GROUPS: Record<string, string> = {
  StackableCurrency: "Currency & essences",
  Currency: "Currency & essences",
  Omen: "Omens",
  SoulCore: "Runes, soul cores & idols",
};

const extraSchema = z.object({
  requirements: z.record(z.string(), z.number()).nullish(),
  properties: z.record(z.string(), z.unknown()).nullish(),
});
const rangeSchema = z.object({ min: z.number(), max: z.number() });
/** Stack sizes and use instructions are not item changes a player cares about. */
const SKIPPED_PROPERTIES = new Set(["stack_size", "stack_size_currency_tab", "directions", "full_stack_turns_into"]);

const labelOf = (key: string): string => key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");

function propertyValue(value: unknown): string | null {
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return cleanTemplate(value);
  const range = rangeSchema.safeParse(value);
  if (!range.success) return null;
  return range.data.min === range.data.max ? String(range.data.min) : `${range.data.min}-${range.data.max}`;
}

function baseStats(repoe: Repoe, id: string): Record<string, string> {
  const base = repoe.base_items[id]!;
  const extra = extraSchema.parse(base);
  const stats: Record<string, string> = {};
  for (const [key, value] of Object.entries(extra.requirements ?? {})) {
    if (value > 0) stats[`Required ${key}`] = String(value);
  }
  for (const [key, value] of Object.entries(extra.properties ?? {})) {
    const text = SKIPPED_PROPERTIES.has(key) ? null : propertyValue(value);
    if (text !== null) stats[key === "description" ? "Effect" : labelOf(key)] = text;
  }
  const implicits = (base.implicits ?? []).flatMap((modId) => {
    const mod = repoe.mods[modId];
    if (!mod) throw new Error(`base ${id} lists implicit ${modId} missing from RePoE mods`);
    return mod.text ? [cleanTemplate(mod.text)] : [];
  });
  if (implicits.length > 0) stats.Implicit = implicits.join("; ");
  return stats;
}

function groupOfClass(repoe: Repoe, classId: string): string | null {
  const material = MATERIAL_GROUPS[classId];
  if (material) return material;
  if (!CRAFTABLE_CLASS_IDS.has(classId) && !FLASK_CLASS_IDS.includes(classId)) return null;
  const name = repoe.item_classes[classId]?.name?.trim();
  if (!name) throw new Error(`RePoE item_classes has no display name for "${classId}"`);
  return name;
}

function slimBases(repoe: Repoe): Record<string, SlimBase> {
  const out: Record<string, SlimBase> = {};
  for (const [id, base] of Object.entries(repoe.base_items)) {
    const name = base.name?.trim();
    // "[DNT]" rows are GGG's internal do-not-translate placeholders
    if (!name || name.includes("[DNT") || base.release_state !== "released") continue;
    const itemClass = groupOfClass(repoe, base.item_class);
    if (itemClass) out[id] = { name, itemClass, stats: baseStats(repoe, id) };
  }
  return out;
}

export function normalizeRepoe(repoe: Repoe, repoeVersion: string): SlimData {
  const parts = craftParts(repoe);
  const mods: Record<string, SlimMod> = {};
  for (const [id, m] of Object.entries(parts.mods)) {
    mods[id] = { text: m.text, affix: m.side, domain: m.domain, family: m.family, level: m.level };
  }
  const classes: Record<string, string[]> = {};
  const listed = new Set<string>();
  for (const [itemClass, combos] of Object.entries(parts.classes)) {
    const ids = new Set<string>();
    for (const combo of Object.values(combos)) {
      for (const pool of [combo.prefix, combo.suffix, combo.desecrated]) {
        for (const tiers of Object.values(pool)) for (const id of Object.keys(tiers)) ids.add(id);
      }
    }
    for (const id of ids) listed.add(id);
    classes[itemClass] = [...ids].sort();
  }
  const crafted = Object.keys(mods).filter((id) => !listed.has(id)).sort();
  if (crafted.length > 0) classes[CRAFTED_GROUP] = crafted;
  return { schemaVersion: SLIM_SCHEMA_VERSION, repoeVersion, mods, classes, bases: slimBases(repoe) };
}
