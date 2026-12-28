import { z } from "zod/v3";

/**
 * Which classes wear what each recipe makes: written offline by `npm run craft:demand` from the
 * owner's build export as anonymous shares (no player, character or item is in the file). The app
 * turns the shares into "hot for Titan" and never prints them.
 */

const share = z.number().min(0).max(100); // percent of characters

/** One group of characters wearing something: `n` characters found, `share` percent of the group. */
const wornSchema = z.object({ n: z.number().int().nonnegative(), share }).strict();

export const recipeDemandSchema = wornSchema
  .extend({
    spec: z.string().length(16), // digest of the result leg it was counted for (specDigest)
    byAscendancy: z.record(wornSchema),
  })
  .strict();

export const craftDemandSchema = z
  .object({
    version: z.literal(1),
    meta: z
      .object({
        source: z.string(),
        league: z.string(),
        from: z.string(), // first and last day the characters were read
        to: z.string(),
        minLevel: z.number().int(),
        sample: z.number().int().positive(),
        population: z.number().int().positive(), // characters the shares are weighted to
      })
      .strict(),
    ascendancies: z.array(z.object({ name: z.string(), sample: z.number().int(), population: z.number().int() }).strict()),
    recipes: z.record(recipeDemandSchema),
  })
  .strict();

export type CraftDemandFile = z.infer<typeof craftDemandSchema>;
export type RecipeDemand = z.infer<typeof recipeDemandSchema>;
export type Worn = z.infer<typeof wornSchema>;

/** Under this many characters a percentage is noise: no share is shown for the group. */
export const MIN_GROUP = 30;
