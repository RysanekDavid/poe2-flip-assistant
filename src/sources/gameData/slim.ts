import { z } from "zod/v3";

/**
 * The normalised slice of one game data version that update diffs compare: only what players craft
 * or trade. Stored for the newest recorded version only; built in a child process from RePoE.
 */
export const SLIM_SCHEMA_VERSION = 1 as const;

/** Essence, alloy and liquid modifiers carry no spawn weight, so no item class lists them. */
export const CRAFTED_GROUP = "Essence, alloy & liquid modifiers";

export const slimModSchema = z.object({
  /** Display template with its value ranges: "(23-28)% increased Fire Damage". */
  text: z.string().min(1),
  affix: z.enum(["prefix", "suffix"]),
  domain: z.enum(["item", "desecrated"]),
  family: z.string(),
  level: z.number().int().nonnegative(),
});
export type SlimMod = z.infer<typeof slimModSchema>;

export const slimBaseSchema = z.object({
  name: z.string().min(1),
  /** Group heading in the Patches tab: an item class ("Rings") or a material group ("Currency"). */
  itemClass: z.string().min(1),
  /** Label → display value: requirements, defences, weapon numbers, implicits, effect text. */
  stats: z.record(z.string(), z.string()),
});
export type SlimBase = z.infer<typeof slimBaseSchema>;

export const slimDataSchema = z.object({
  schemaVersion: z.literal(SLIM_SCHEMA_VERSION),
  repoeVersion: z.string().min(1),
  mods: z.record(z.string(), slimModSchema),
  /** Item class → ids of the mods that can appear on it. */
  classes: z.record(z.string(), z.array(z.string())),
  /** Keyed by RePoE metadata id, so a rename reads as a change rather than remove + add. */
  bases: z.record(z.string(), slimBaseSchema),
});
export type SlimData = z.infer<typeof slimDataSchema>;
