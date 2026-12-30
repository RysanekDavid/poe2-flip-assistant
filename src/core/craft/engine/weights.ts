import { existsSync, readFileSync } from "node:fs";
import { z } from "zod/v3";

/**
 * Modifier spawn weights, injected. The game files only say whether a mod can appear, so every number
 * comes from Krakenbul's community table. Plans may use it, but the table is not ours to publish: this
 * repository holds the format and a made-up test fixture, never the numbers. Without a table the engine
 * refuses to solve. Equal weights per family would be 10-20 times too optimistic for the mods that
 * matter most.
 */

export const WEIGHT_TABLE_VERSION = 1 as const;

const WeightRowSchema = z.object({
  weight: z.number().positive().finite(),
  /** Not in the source for this mod: copied from a similar mod, tier or base. */
  inferred: z.boolean(),
  /** Why the number is what it is, when it is inferred. */
  note: z.string().min(1).optional(),
});

const ClassWeightsSchema = z.object({
  itemClass: z.string().min(1),
  /** Game patch the source describes, which may be older than the current game. */
  patch: z.string().min(1),
  mods: z.record(z.string(), WeightRowSchema),
});

export const WeightTableSchema = z.object({
  schemaVersion: z.literal(WEIGHT_TABLE_VERSION),
  /** "measured": a community or own table. "synthetic": made up for tests, never for a plan. */
  kind: z.enum(["measured", "synthetic"]),
  source: z.string().min(1),
  sourceDate: z.string().min(1),
  licence: z.string().min(1),
  classes: z.array(ClassWeightsSchema).min(1),
});
export type WeightTable = z.infer<typeof WeightTableSchema>;

export interface ClassWeights {
  itemClass: string;
  source: string;
  patch: string;
  kind: WeightTable["kind"];
  weightOf: (modId: string) => number | null;
  inferred: (modId: string) => boolean;
}

export class MissingWeightsError extends Error {
  override name = "MissingWeightsError";
}

export function parseWeightTable(raw: unknown): WeightTable {
  const parsed = WeightTableSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const where = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`);
  throw new Error(`modifier weight table is malformed (${where.join("; ")})`);
}

/** Reads the private table. `path` comes from CRAFT_WEIGHTS_PATH; an empty one is refused, not guessed. */
export function loadWeightTable(path: string): WeightTable {
  if (path.trim() === "") throw new MissingWeightsError("no modifier weight table: set CRAFT_WEIGHTS_PATH to a table file. The engine does not guess odds");
  if (!existsSync(path)) throw new MissingWeightsError("the modifier weight table named by CRAFT_WEIGHTS_PATH does not exist. The engine does not guess odds");
  const table = parseWeightTable(JSON.parse(readFileSync(path, "utf8")));
  if (table.kind === "synthetic") throw new MissingWeightsError("CRAFT_WEIGHTS_PATH names a made-up test table. The engine does not plan with it");
  return table;
}

export function classWeights(table: WeightTable, itemClass: string): ClassWeights {
  const c = table.classes.find((x) => x.itemClass === itemClass);
  if (!c) throw new MissingWeightsError(`the weight table has no weights for ${itemClass}. The engine does not guess odds`);
  return {
    itemClass,
    source: table.source,
    patch: c.patch,
    kind: table.kind,
    weightOf: (id) => c.mods[id]?.weight ?? null,
    inferred: (id) => c.mods[id]?.inferred ?? true,
  };
}
