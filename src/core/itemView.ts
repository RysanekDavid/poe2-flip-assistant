import { z } from "zod/v3";

/**
 * One item as the shared in-game style window draws it. Plain data with no catalog behind it, so the
 * server can resolve a recipe preview into it and the browser never loads the craft catalog.
 * Client-safe; /api/craft/previews is parsed against these schemas.
 */

const rarity = z.enum(["Normal", "Magic", "Rare", "Unique"]);
const affixSide = z.enum(["prefix", "suffix", "any"]);
/** How a modifier got on the item. "junk" = any unwanted mod, "hidden" = unrevealed desecrated. */
const lineOrigin = z.enum(["explicit", "fractured", "crafted", "desecrated", "junk", "hidden"]);

export const itemViewLineSchema = z.object({
  key: z.string(), // stable across states of one item — the new / gone diff is keyed on it
  side: affixSide,
  origin: lineOrigin,
  text: z.string(), // "\n" separates the lines of a hybrid modifier
  tier: z.object({ rank: z.number(), of: z.number() }).nullable(), // counts up from the lowest tier, like the game
  target: z.boolean(), // the outcome you are after, not a guaranteed one
  hint: z.string().optional(), // detail for the tooltip that would only confuse on the line itself
});

const itemViewPropertySchema = z.object({ label: z.string(), value: z.string(), augmented: z.boolean().optional() });

export const itemViewSchema = z.object({
  name: z.string().nullable(), // unique / listing name; null for crafted items (only the base is known)
  baseName: z.string(),
  itemClass: z.string(),
  rarity,
  ilvl: z.number().nullable(),
  properties: z.array(itemViewPropertySchema),
  quality: z.number(),
  qualityNote: z.string().nullable(), // which catalyst the quality is, when it is not plain quality
  sockets: z.number(),
  augments: z.array(z.string()), // effects of socketed runes
  implicits: z.array(z.string()),
  lines: z.array(itemViewLineSchema),
  open: z.object({ prefix: z.number(), suffix: z.number() }).nullable(), // null: limit unknown, show nothing
  corrupted: z.boolean(),
  sanctified: z.boolean(),
});

/** A recipe's item through the craft: what you buy, then every guide step that changes it. */
export const resolvedPreviewSchema = z.object({
  base: itemViewSchema,
  /** True when the recipe names a class, not one base type — the window says "example base". */
  exampleBase: z.boolean(),
  steps: z.array(
    z.object({
      step: z.number(),
      /** "afterMiss" starts from the previous step's miss; "optional" is not part of the finished item. */
      kind: z.enum(["main", "afterMiss", "optional"]),
      after: itemViewSchema,
      miss: itemViewSchema.nullable(),
      /** The missed item carried through the later steps ("continue anyway"). */
      missPath: z.array(z.object({ step: z.number(), item: itemViewSchema })),
    }),
  ),
  finished: itemViewSchema,
});

export const recipePreviewsResponseSchema = z.object({ previews: z.record(z.string(), resolvedPreviewSchema) });

export type AffixSide = z.infer<typeof affixSide>;
export type ItemViewLine = z.infer<typeof itemViewLineSchema>;
export type ItemViewProperty = z.infer<typeof itemViewPropertySchema>;
export type ItemView = z.infer<typeof itemViewSchema>;
export type ResolvedPreview = z.infer<typeof resolvedPreviewSchema>;
