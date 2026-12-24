import { z } from "zod/v3";

/** Game data update contracts: the stored diff and what /api/patches/data-updates serves. Pure. */

/** Where GGG publishes the notes. Linked for the reader only — never fetched (terms forbid bots). */
export const NEW_PATCH_NOTES_URL = "https://pathofexile2.com/community/patch-notes";

const modShape = {
  /** Mod text without its numbers: "% increased Fire Damage". */
  label: z.string(),
  /** Full template of the newest version that has the mod; recipe matching reads it. */
  text: z.string(),
  affix: z.enum(["prefix", "suffix"]),
  desecrated: z.boolean(),
  /** 1 = lowest modifier level in the family on this item class, as the craft tools count it. */
  tier: z.number().int().positive(),
  level: z.number().int().nonnegative(),
};

export const dataChangeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("mod_changed"), ...modShape, from: z.string(), to: z.string() }),
  z.object({ kind: z.literal("mod_added"), ...modShape, value: z.string() }),
  z.object({ kind: z.literal("mod_removed"), ...modShape, value: z.string() }),
  z.object({ kind: z.literal("base_added"), name: z.string() }),
  z.object({ kind: z.literal("base_removed"), name: z.string() }),
  z.object({
    kind: z.literal("base_changed"),
    name: z.string(),
    lines: z.array(z.object({ stat: z.string(), from: z.string().nullable(), to: z.string().nullable() })),
  }),
]);
export type DataChange = z.infer<typeof dataChangeSchema>;

export const itemDataDiffSchema = z.object({
  schemaVersion: z.literal(1),
  fromVersion: z.string(),
  toVersion: z.string(),
  groups: z.array(z.object({ itemClass: z.string(), changes: z.array(dataChangeSchema).min(1) })),
});
export type ItemDataDiff = z.infer<typeof itemDataDiffSchema>;

export const dataUpdateSchema = z.object({
  version: z.string(),
  previousVersion: z.string(),
  /** Player-facing patch number: "1.0.1". */
  patch: z.string(),
  publishedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  groups: z.array(
    z.object({
      itemClass: z.string(),
      changes: z.array(z.object({ change: dataChangeSchema, recipes: z.array(z.string()) })),
    }),
  ),
});
export type DataUpdate = z.infer<typeof dataUpdateSchema>;

export const dataUpdatesResponseSchema = z.object({ updates: z.array(dataUpdateSchema) });
export type DataUpdatesResponse = z.infer<typeof dataUpdatesResponseSchema>;
