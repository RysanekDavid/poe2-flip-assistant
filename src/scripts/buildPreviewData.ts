/*
 * Writes src/data/poe2/craft/preview-data.json: base properties, rune-gated modifiers and rune
 * effects for the recipe previews, read from the committed RePoE snapshot and entity catalog.
 * Offline; re-run after a data refresh or when a preview names a new base, rune mod or rune
 * (testCraftPreview fails when the committed file differs). Run: npm run build:preview-data
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { z } from "zod/v3";
import { PREVIEW_DATA_PATH, type PreviewData } from "../core/craftPreview/previewData";
import { ALL_PREVIEWS } from "../core/craftPreview/allPreviews";
import type { PreviewOps, RecipePreview } from "../core/craftPreview/schema";
import { cleanTemplate, DATA_DIR, loadSnapshot, parseSnapshotShape, readSnapshot, type Repoe } from "./repoe/snapshot";

const RangeSchema = z.object({ min: z.number(), max: z.number() });
const PropertiesSchema = z
  .object({
    drop_level: z.number(),
    properties: z
      .object({
        physical_damage_min: z.number().nullish(),
        physical_damage_max: z.number().nullish(),
        attack_time: z.number().nullish(),
        critical_strike_chance: z.number().nullish(),
        armour: RangeSchema.nullish(),
        evasion: RangeSchema.nullish(),
        energy_shield: RangeSchema.nullish(),
        block: z.number().nullish(),
      })
      .nullish(),
    requirements: z.object({ level: z.number(), strength: z.number(), dexterity: z.number(), intelligence: z.number() }).nullish(),
  })
  .passthrough();

const span = (r: { min: number; max: number }): string => (r.min === r.max ? String(r.max) : `${r.min}-${r.max}`);

/** In-game property lines of a base, in tooltip order. */
function propertiesOf(raw: unknown): { label: string; value: string }[] {
  const { properties: p, requirements: req } = PropertiesSchema.parse(raw);
  const out: { label: string; value: string }[] = [];
  const push = (label: string, value: string): void => void out.push({ label, value });
  if (p?.physical_damage_min != null && p.physical_damage_max != null) push("Physical Damage", `${p.physical_damage_min}-${p.physical_damage_max}`);
  if (p?.critical_strike_chance != null) push("Critical Hit Chance", `${(p.critical_strike_chance / 100).toFixed(2)}%`);
  if (p?.attack_time != null) push("Attacks per Second", (1000 / p.attack_time).toFixed(2));
  if (p?.block != null) push("Block chance", `${p.block}%`);
  if (p?.armour) push("Armour", span(p.armour));
  if (p?.evasion) push("Evasion Rating", span(p.evasion));
  if (p?.energy_shield) push("Energy Shield", span(p.energy_shield));
  if (req) {
    const attrs = ([["Str", req.strength], ["Dex", req.dexterity], ["Int", req.intelligence]] as const).filter(([, v]) => v > 0);
    const parts = [...(req.level > 1 ? [`Level ${req.level}`] : []), ...attrs.map(([a, v]) => `${v} ${a}`)];
    if (parts.length > 0) push("Requires", parts.join(", "));
  }
  return out;
}

const EntitySchema = z.object({ entities: z.array(z.object({ id: z.string(), repoe_id: z.string().nullish() })) });
/** Socket effects per category ("All", "Armour", "Gloves", "Martial Weapon", …), as RePoE words them. */
const AugmentsSchema = z.object({
  sources: z.object({
    // some runes (plain attribute ones) carry no text at all — they are rejected below if a preview uses one
    augments: z.record(z.string(), z.object({ categories: z.record(z.string(), z.object({ stat_text: z.array(z.string()).optional() })) })),
  }),
});

const opsOf = (p: RecipePreview): PreviewOps[] => p.steps.flatMap((s) => (s.miss ? [s, s.miss] : [s]));

function referenced(previews: readonly RecipePreview[]): { bases: string[]; runeMods: string[]; augments: string[] } {
  const runeMods = new Set<string>();
  const augments = new Set<string>();
  for (const p of previews) {
    for (const ops of opsOf(p)) {
      for (const line of ops.add ?? []) if ("runeMod" in line) runeMods.add(line.runeMod);
      for (const a of ops.augments ?? []) augments.add(a);
    }
  }
  return { bases: [...new Set(previews.map((p) => p.base))].sort(), runeMods: [...runeMods].sort(), augments: [...augments].sort() };
}

function baseRecords(repoe: Repoe, names: readonly string[]): PreviewData["bases"] {
  const released = new Map(Object.values(repoe.base_items).filter((b) => b.release_state === "released").map((b) => [b.name, b]));
  return Object.fromEntries(
    names.map((name) => {
      const base = released.get(name);
      if (!base) throw new Error(`preview base "${name}" is not a released base in the RePoE snapshot`);
      return [name, { dropLevel: PropertiesSchema.parse(base).drop_level, properties: propertiesOf(base) }];
    }),
  );
}

function runeRecords(repoe: Repoe, ids: readonly string[]): PreviewData["runeMods"] {
  return Object.fromEntries(
    ids.map((id) => {
      const m = repoe.mods[id];
      if (!m?.text || (m.generation_type !== "prefix" && m.generation_type !== "suffix")) throw new Error(`rune modifier ${id} is not in the RePoE snapshot`);
      return [id, { side: m.generation_type, level: m.required_level, text: cleanTemplate(m.text) }];
    }),
  );
}

function augmentRecords(ids: readonly string[]): PreviewData["augments"] {
  const { augments } = parseSnapshotShape(AugmentsSchema, readSnapshot().decoded, "RePoE augments").sources;
  const file = readFileSync(join(DATA_DIR, "entities.json.gz"));
  const repoeIds = new Map(EntitySchema.parse(JSON.parse(gunzipSync(file).toString("utf8"))).entities.map((e) => [e.id, e.repoe_id]));
  return Object.fromEntries(
    ids.map((id) => {
      const record = augments[repoeIds.get(id) ?? ""];
      if (!record) throw new Error(`augment ${id}: not an entity with a RePoE augment record`);
      const texts = Object.entries(record.categories).flatMap(([k, v]) => (v.stat_text ? [[k, v.stat_text.map(cleanTemplate).join("\n")]] : []));
      if (texts.length === 0) throw new Error(`augment ${id}: the RePoE record has no effect text`);
      return [id, Object.fromEntries(texts)];
    }),
  );
}

export function buildPreviewData(): PreviewData {
  const { manifest, repoe, gameDataPatch } = loadSnapshot();
  const need = referenced(Object.values(ALL_PREVIEWS));
  return {
    sourceSha256: manifest.artifact_sha256,
    gameDataPatch,
    bases: baseRecords(repoe, need.bases),
    runeMods: runeRecords(repoe, need.runeMods),
    augments: augmentRecords(need.augments),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeFileSync(PREVIEW_DATA_PATH, `${JSON.stringify(buildPreviewData(), null, 2)}\n`);
  console.log(`[preview-data] wrote ${PREVIEW_DATA_PATH}`);
}
