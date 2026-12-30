import { z } from "zod/v3";

/** The expert decision corpus, as far as scoring reads it. Fields it does not use are let through. */

const SideSchema = z.enum(["prefix", "suffix"]);

const CaseModSchema = z.object({
  text: z.string().min(1),
  side: SideSchema.nullable().catch(null),
  /** Counted from the best: 1 is the top tier. */
  tier: z.number().int().positive().nullable().default(null),
  kind: z.enum(["explicit", "crafted", "desecrated", "fractured", "marked"]).nullable().default("explicit"),
  wanted: z.boolean().nullable().default(null),
});
export type CaseMod = z.infer<typeof CaseModSchema>;

/** What is on an item, as a case or a player writes it down. */
export const ItemShape = {
  mods: z.array(CaseModSchema).default([]),
  openPrefix: z.number().int().nullable().default(null),
  openSuffix: z.number().int().nullable().default(null),
};

const DecisionSchema = z.object({
  n: z.number().int(),
  t: z.string().nullable(),
  state: z.object({
    rarity: z.string().nullable(),
    ...ItemShape,
    otherState: z.string().nullable().default(null),
  }),
  action: z.object({
    do: z.string(),
    materials: z.array(z.string()).default([]),
    omens: z.array(z.string()).default([]),
    side: SideSchema.nullable().catch(null),
  }),
  outcomeWanted: z.boolean().nullable().default(null),
  onMiss: z.string().nullable().default(null),
  attemptsShown: z.number().nullable().default(null),
  statedCostDiv: z.number().nullable().default(null),
  /** Everything the one stated price pays for, one use each, where that is more or less than this decision lists. */
  statedCostCovers: z.object({ materials: z.array(z.string().min(1)).min(1), evidence: z.string().min(1) }).nullish(),
  reason: z.string().nullable().default(null),
  confidence: z.string().nullable().default(null),
});
export type CaseDecision = z.infer<typeof DecisionSchema>;

const WishedModSchema = z.object({ text: z.string().min(1), side: SideSchema.nullable().catch(null), minTier: z.number().int().positive().nullish(), minValue: z.number().nullish(), t: z.string().nullish() });
export type WishedMod = z.infer<typeof WishedModSchema>;

export const CraftCaseSchema = z.object({
  videoId: z.string().min(1),
  itemClass: z.string().min(1),
  base: z.string().nullable(),
  ilvl: z.number().nullable().default(null),
  purpose: z.string().nullable().default(null),
  target: z.object({ keyMods: z.array(WishedModSchema).default([]), acceptedSideMods: z.array(WishedModSchema).default([]) }).nullish(),
  start: z.object({ kind: z.string().nullable(), mods: z.array(CaseModSchema).default([]), priceDiv: z.number().nullable().default(null), priceAsSaid: z.string().nullable().default(null) }).nullish(),
  economics: z.object({ totalCostDiv: z.number().positive().nullable().default(null) }).nullish(),
  decisions: z.array(DecisionSchema),
  /** What the creator says holds for every such craft. */
  generalRules: z.array(z.object({ rule: z.string().min(1) })).default([]),
});
export type CraftCase = z.infer<typeof CraftCaseSchema>;

export function parseCase(raw: unknown, name: string): CraftCase {
  const parsed = CraftCaseSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const where = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`);
  throw new Error(`craft case ${name} is malformed (${where.join("; ")})`);
}
