import { z } from "zod/v3";

/**
 * The hand-curated side of a recipe preview: the bought item plus one delta per guide step that
 * changes it. Modifiers are referenced by craft-catalog mod id, so their text, roll range and tier
 * follow a data refresh — resolve.ts turns these deltas into what the item window draws.
 */

const side = z.enum(["prefix", "suffix"]);
const origin = z.enum(["fractured", "crafted", "desecrated"]);

export const previewLineSchema = z.union([
  // A craft-catalog modifier. `target` = the roll you are after; the step does not guarantee it.
  z.object({ id: z.string(), mod: z.string(), origin: origin.optional(), target: z.boolean().optional() }).strict(),
  // A modifier only a socketed rune unlocks (RePoE, not in the craft catalog).
  z.object({ id: z.string(), runeMod: z.string(), target: z.boolean().optional() }).strict(),
  // Any modifier you do not care about; a Forgemark reforge can leave one Fractured.
  z.object({ id: z.string(), junk: side, origin: z.literal("fractured").optional() }).strict(),
  // A desecrated modifier before the Well of Souls reveals it.
  z.object({ id: z.string(), hidden: side }).strict(),
]);

const opsShape = {
  rarity: z.enum(["Magic", "Rare"]).optional(),
  add: z.array(previewLineSchema).optional(),
  remove: z.array(z.string()).optional(),
  fracture: z.string().optional(),
  quality: z.number().int().min(0).max(70).optional(),
  catalyst: z.string().optional(), // catalyst id the quality came from: its matching mods are raised
  sockets: z.number().int().min(0).max(3).optional(),
  augments: z.array(z.string()).optional(), // replaces what is socketed
  corrupt: z.literal(true).optional(),
  sanctify: z.literal(true).optional(),
} as const;

export const previewOpsSchema = z.object(opsShape).strict();

export const previewStepSchema = z
  .object({
    ...opsShape,
    step: z.number().int().positive(), // 1-based index into the flattened guide
    miss: previewOpsSchema.optional(), // the item when this step goes wrong, if the guide says
    noMiss: z.string().min(1).optional(), // why a step with a failure note draws no missed item
    unchanged: z.string().min(1).optional(), // why a step that spends materials leaves the item as it was
    afterMiss: z.literal(true).optional(), // taken only when the step before missed: starts from that miss
    optional: z.literal(true).optional(), // a gamble the finished item does not include
  })
  .strict();

export const recipePreviewSchema = z
  .object({
    base: z.string().min(1), // craft-catalog base name (an example one when the recipe names a class)
    ilvl: z.number().int().min(1).max(100),
    start: z
      .object({
        rarity: z.enum(["Normal", "Magic", "Rare"]),
        lines: z.array(previewLineSchema),
        quality: z.number().int().optional(),
        sockets: z.number().int().optional(),
      })
      .strict(),
    steps: z.array(previewStepSchema),
  })
  .strict();

export type PreviewLine = z.infer<typeof previewLineSchema>;
export type PreviewOps = z.infer<typeof previewOpsSchema>;
export type PreviewStep = z.infer<typeof previewStepSchema>;
export type RecipePreview = z.infer<typeof recipePreviewSchema>;
