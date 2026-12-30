import { z } from "zod/v3";

/**
 * What the crafter wants, as data: the classes a modifier can fall into and the results an item can
 * be sold or used as. A class groups tiers that are worth the same, so an item is a handful of
 * classes instead of a hundred mods. Everything not named here is sorted by the engine itself: it
 * becomes a blocker when it shares a mod group with something wanted, otherwise neutral.
 */

export const ROLE = ["key", "accepted"] as const;

const ClassSpecSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9]*$/),
    label: z.string().min(1),
    /** What it stands for in the player's words, where several classes fulfil the same wish. */
    wish: z.string().min(1).optional(),
    /** key: the mod the craft is built around. Losing it on a rare item ends the attempt. */
    role: z.enum(ROLE),
    /** What the player gives for this mod on a finished item, over one that is just good enough, in Divine Orbs. */
    worth: z.number().nonnegative().optional(),
    side: z.enum(["prefix", "suffix"]),
    /** Catalog families whose tiers between the two modifier levels belong here. */
    families: z.array(z.string().min(1)).default([]),
    minLevel: z.number().int().nonnegative().default(0),
    maxLevel: z.number().int().positive().default(100),
    /** Single mods by id: crafted-only and lich mods. */
    modIds: z.array(z.string().min(1)).default([]),
  })
  .refine((c) => c.families.length + c.modIds.length > 0, "a class needs a family or a mod id");
export type ClassSpec = z.infer<typeof ClassSpecSchema>;

const NeedSchema = z.object({ anyOf: z.array(z.string().min(1)).min(1), count: z.number().int().positive().default(1) });
export type Need = z.infer<typeof NeedSchema>;

const ResultSpecSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  /** Higher is better; only used to order the report. */
  grade: z.number().int(),
  rarity: z.enum(["M", "R"]),
  /** Every need is met by its own, distinct mod. */
  needs: z.array(NeedSchema).min(1),
  /** Counts as the item the crafter set out to make. */
  full: z.boolean().default(false),
  /** Good enough to use (own-use goal). Full results always are. */
  acceptable: z.boolean().default(false),
});
export type ResultSpec = z.infer<typeof ResultSpecSchema>;

export const TargetSpecSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    itemClass: z.string().min(1),
    base: z.string().min(1),
    ilvl: z.number().int().positive(),
    classes: z.array(ClassSpecSchema).min(1),
    results: z.array(ResultSpecSchema).min(1),
    /**
     * Neutral mods are split at this modifier level, because Omen of Whittling removes the lowest
     * level first and a low neutral shields a wanted mod.
     */
    whittleSplit: z.number().int().positive(),
    /** Essences and alloys the search does not try, each with the reason. Printed with the plan. */
    leftOut: z.array(z.object({ itemId: z.string().min(1), why: z.string().min(1) })).default([]),
    /** Where each choice comes from, printed with the plan. */
    evidence: z.array(z.string().min(1)).min(1),
    /** What follows from it for a player, without how anybody knows. */
    plainNotes: z.array(z.string().min(1)).default([]),
  })
  .superRefine((t, ctx) => {
    const ids = new Set(t.classes.map((c) => c.id));
    if (ids.size !== t.classes.length) ctx.addIssue({ code: "custom", message: "class ids must be unique" });
    if (!t.classes.some((c) => c.role === "key")) ctx.addIssue({ code: "custom", message: "a target needs a key class" });
    for (const r of t.results) for (const n of r.needs) for (const id of n.anyOf) if (!ids.has(id)) ctx.addIssue({ code: "custom", message: `result ${r.id} needs unknown class ${id}` });
  });
export type TargetSpec = z.infer<typeof TargetSpecSchema>;
export type TargetSpecInput = z.input<typeof TargetSpecSchema>;

export const defineTarget = (input: TargetSpecInput): TargetSpec => TargetSpecSchema.parse(input);
