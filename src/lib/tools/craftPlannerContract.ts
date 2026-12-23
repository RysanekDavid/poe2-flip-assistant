import { z } from "zod/v3";
import type { MaterialGroup } from "../../core/craftMaterials";
import { claimVerdictSchema } from "../claim";
import { planStartSchema, startViewSchema, targetGroupSchema } from "./craftPlannerContractStart";

/**
 * GET /api/tools/craft-planner and POST /api/tools/craft-planner/plan. Shared by the routes and the
 * (PR 3) planner UI, so a server-side shape change fails the client parse loudly. Client-safe: no
 * server imports. Every odds and cost number carries its basis — zod refuses a number without one.
 */

export const PLANNER_CLASSES = ["Rings", "Amulets", "Belts", "Jewels"] as const;
export const plannerClassSchema = z.enum(PLANNER_CLASSES);

export const BASIS = ["exact", "estimate", "unknown"] as const;
export const basisSchema = z.enum(BASIS);

const sideSchema = z.enum(["prefix", "suffix"]);
const prob = z.number().min(0).max(1);

export const estimateSchema = z
  .object({
    point: prob.nullable(),
    low: prob.nullable(),
    high: prob.nullable(),
    basis: basisSchema,
    formula: z.string().min(1),
    inputs: z.record(z.string(), z.union([z.number(), z.string()])),
  })
  .superRefine((e, ctx) => {
    if (e.low == null || e.high == null) ctx.addIssue({ code: "custom", message: "odds need their bounds" });
    else if (e.point != null && (e.point < e.low - 1e-12 || e.point > e.high + 1e-12)) ctx.addIssue({ code: "custom", message: "odds point outside its band" });
    if (e.basis !== "unknown" && e.point == null) ctx.addIssue({ code: "custom", message: `${e.basis} odds need a point value` });
  });
export type EstimateView = z.infer<typeof estimateSchema>;

export const bandSchema = z
  .object({ point: z.number().nonnegative(), low: z.number().nonnegative(), high: z.number().nonnegative() })
  .refine((b) => b.low <= b.point + 1e-9 && b.point <= b.high + 1e-9, "band must hold low ≤ point ≤ high");
export type BandView = z.infer<typeof bandSchema>;

export const targetSpecSchema = z.object({
  family: z.string().trim().min(1).max(120),
  side: sideSchema,
  /** The minimum tier you accept (its catalog mod id); better tiers count too. */
  minModId: z.string().trim().min(1).max(160),
  /** The finished item must carry this mod fractured. */
  fractured: z.boolean().default(false),
});
export type TargetSpecInput = z.infer<typeof targetSpecSchema>;

export const planRequestSchema = z
  .object({
    itemClass: plannerClassSchema,
    base: z.string().trim().min(1).max(80),
    ilvl: z.number().int().min(1).max(100),
    targets: z.array(targetSpecSchema).max(6, "an item holds at most 6 affixes"),
    /** Mod pools: "any `need` of these" per side (at most one pool per side). */
    groups: z.array(targetGroupSchema).max(2).optional(),
    /** Where the plan starts; absent = a clean base. */
    start: planStartSchema.optional(),
    /** Admit methods whose core rule is unverified (each step then carries the badge). */
    includeUnverified: z.boolean().default(false),
    /** Optional finished-item catalyst quality (rings/amulets). */
    quality: z.object({ catalyst: z.string().trim().min(1).max(60), pct: z.number().int().min(1).max(70) }).nullable().default(null),
  })
  .refine((r) => r.targets.length + (r.groups ?? []).length > 0, "pick at least one mod")
  .refine((r) => new Set(r.targets.map((t) => t.minModId)).size === r.targets.length, "the same mod is picked twice")
  .refine((r) => new Set((r.groups ?? []).map((g) => g.side)).size === (r.groups ?? []).length, "one pool per side");
export type PlanRequest = z.infer<typeof planRequestSchema>;

export const feasibilityIssueSchema = z.object({
  severity: z.enum(["impossible", "warn"]),
  rule: z.string(),
  message: z.string(),
  grade: claimVerdictSchema,
  source: z.string(),
  target: z.number().int().nullable(),
});
export type FeasibilityIssueView = z.infer<typeof feasibilityIssueSchema>;

const MATERIAL_GROUP_IDS = ["omen", "essence", "catalyst", "bone", "currency", "delirium", "rune"] as const satisfies readonly MaterialGroup[];
const materialRefSchema = z.object({ id: z.string(), label: z.string(), group: z.enum(MATERIAL_GROUP_IDS) });

export const planMaterialSchema = materialRefSchema.extend({
  /** Expected quantity, retries (and restarts) included — an estimate, never an instruction. */
  qty: bandSchema,
  unitDiv: z.number().positive().nullable(),
  totalDiv: bandSchema.nullable(),
});
export type PlanMaterialView = z.infer<typeof planMaterialSchema>;

const retryRefSchema = z.object({ phase: z.string(), step: z.number().int().positive().optional() });

export const instructionSchema = z.object({
  do: z.string().min(1),
  why: z.string(),
  check: z.string().nullable(),
  pick: z.array(z.string()),
  onFail: z.string().nullable(),
  retryTo: retryRefSchema.nullable(),
  /** Where the why comes from, as player-readable labels (the why itself carries no citations). */
  sources: z.array(z.object({ label: z.string().min(1), url: z.string().url().nullable() })),
});

/** The abstract item after a step: which slots hold a wanted mod (target index) and which hold junk. */
export const itemStateSchema = z.object({
  rarity: z.enum(["Normal", "Magic", "Rare"]),
  quality: z.number().nonnegative(),
  catalyst: z.string().nullable(),
  affixes: z.array(
    z.object({
      /** "any": a junk mod whose side the plan can't know in advance. */
      side: z.enum(["prefix", "suffix", "any"]),
      kind: z.enum(["explicit", "fractured", "crafted", "desecrated"]),
      target: z.number().int().nonnegative().nullable(),
      /** A pool slot: which of its candidates landed (index into that target's candidates). */
      alt: z.number().int().nonnegative().nullable().default(null),
      unrevealed: z.boolean(),
    }),
  ),
});
export type ItemStateView = z.infer<typeof itemStateSchema>;

/**
 * A step no player would click through: one material's expected uses pass the planner's sanity
 * limit. The numbers are the same model's — the flag only says them out loud.
 */
export const impracticalSchema = z.object({
  materialId: z.string(),
  label: z.string(),
  /** Expected uses of that material on this step, retries included. */
  clicks: bandSchema,
  /** The step's headline odds for one click (the mod it aims at), null when unknown. */
  perClick: prob.nullable(),
  /** Repairing a miss can remove a mod the step already landed (the main reason such a count explodes). */
  undoRisk: z.boolean(),
});
export type ImpracticalView = z.infer<typeof impracticalSchema>;

export const planStepSchema = z.object({
  index: z.number().int().nonnegative(),
  phase: z.string().min(1),
  method: z.string(),
  instructions: z.array(instructionSchema).min(1),
  odds: estimateSchema,
  cost: z.object({ div: bandSchema.nullable(), basis: basisSchema }),
  /** Success chance of a step whose miss restarts the plan on a new base (a fracture), else null. */
  restartP: prob.nullable(),
  materials: z.array(planMaterialSchema),
  rules: z.array(z.string()),
  grade: claimVerdictSchema,
  unverified: z.string().nullable(),
  after: itemStateSchema,
  /** Set when the step is not realistic as planned; null otherwise (absent from a server older than the flag). */
  impractical: impracticalSchema.nullable().default(null),
});
export type PlanStepView = z.infer<typeof planStepSchema>;

/** A tier of one family: k of n counts up from the lowest level, like the picker and the item tooltip. */
const tierRefSchema = z.object({ modId: z.string(), text: z.string(), level: z.number().int(), k: z.number().int().positive(), n: z.number().int().positive() });

const changeBase = z.object({
  /** Index into the request's targets. */
  target: z.number().int().nonnegative(),
  side: sideSchema,
  family: z.string(),
  from: tierRefSchema,
});

/** One edit to the request: accept a lower minimum tier, or give the mod up. */
export const targetChangeSchema = z.discriminatedUnion("kind", [changeBase.extend({ kind: z.literal("relax"), to: tierRefSchema }), changeBase.extend({ kind: z.literal("drop") })]);
export type TargetChangeView = z.infer<typeof targetChangeSchema>;

/** A cheaper version of the request, costed by the same model (never a shortcut estimate). */
export const alternativeSchema = z.object({
  changes: z.array(targetChangeSchema).min(1),
  /** The request's targets with the changes applied: planning them gives exactly these totals. */
  targets: z.array(targetSpecSchema).min(1),
  totals: z.object({ div: bandSchema.nullable(), basis: basisSchema }),
  /** The cheaper plan still has a step past the sanity limit. */
  impractical: z.boolean(),
});
export type AlternativeView = z.infer<typeof alternativeSchema>;

const guideStepSchema = z.object({
  do: z.string(),
  why: z.string().optional(),
  mats: z.array(materialRefSchema).optional(),
  warning: z.string().optional(),
  onFail: z.string().optional(),
  retryFrom: retryRefSchema.optional(),
  pick: z.array(z.string()).optional(),
  check: z.string().optional(),
  unverified: z.string().optional(),
});

export const craftGuideSchema = z.object({
  goal: z.string(),
  shopping: z.string(),
  marketCheck: z.string(),
  phases: z.array(z.object({ title: z.string().min(1), steps: z.array(guideStepSchema).min(1) })).min(1),
  brick: z.string(),
});

export const planTargetSchema = z.object({
  idx: z.number().int().nonnegative(),
  modId: z.string(),
  text: z.string(),
  side: sideSchema,
  level: z.number().int(),
  source: z.enum(["natural", "essence", "desecrated"]),
  fractured: z.boolean(),
  /** Index of the request's pool this slot belongs to; null for a single mod. */
  group: z.number().int().nonnegative().nullable().default(null),
  /** A pool slot's candidates, in the order the plan assumes they land (likeliest first). */
  candidates: z.array(z.object({ modId: z.string(), text: z.string(), level: z.number().int() })).default([]),
});

export const planResponseSchema = z.object({
  kind: z.literal("plan"),
  league: z.string(),
  base: z.object({ name: z.string(), itemClass: plannerClassSchema, ilvl: z.number().int() }),
  targets: z.array(planTargetSchema),
  feasibility: z.array(feasibilityIssueSchema),
  steps: z.array(planStepSchema).min(1),
  guide: craftGuideSchema,
  bill: z.array(planMaterialSchema),
  /** Expected spend without the base; null while any material is unpriced. */
  totals: z.object({ div: bandSchema.nullable(), exalt: bandSchema.nullable(), basis: basisSchema }),
  unpriced: z.array(z.string()),
  /** null while the exchange rate is not loaded: amounts then show in Divine only. */
  exaltPerDivine: z.number().positive().nullable(),
  /** Material id → poecdn art, for every material the plan names. */
  icons: z.record(z.string(), z.string()),
  patch: z.object({ rules: z.string(), data: z.string(), repoe: z.string(), reverifyAfter: z.string() }),
  rulesStale: z.boolean(),
  expanded: z.number().int().nonnegative(),
  /** Up to 3 cheaper requests, only when a step is impractical; cheapest realistic first (absent from an older server). */
  alternatives: z.array(alternativeSchema).max(3).default([]),
  /** The cheaper-target search hit its time budget: more options may exist than these. */
  alternativesTruncated: z.boolean().default(false),
  start: startViewSchema.default({ kind: "clean" }),
  /** A bought start: materials + the bases bought at the player's price; div null = no price entered or a material unpriced. */
  totalsWithBase: z.object({ div: bandSchema.nullable(), basis: basisSchema }).nullable().default(null),
});
export type PlanResponse = z.infer<typeof planResponseSchema>;

/** 422 body: why there is no plan, with the graded rules behind it. */
export const planRejectedSchema = z.object({ error: z.string(), feasibility: z.array(feasibilityIssueSchema) });
export type PlanRejected = z.infer<typeof planRejectedSchema>;

const tierSchema = z.object({ modId: z.string(), level: z.number().int(), text: z.string() });

export const plannerCatalogSchema = z.object({
  kind: z.literal("catalog"),
  classes: z.array(
    z.object({
      itemClass: plannerClassSchema,
      bases: z.array(z.object({ name: z.string(), implicits: z.array(z.string()), caps: z.object({ p: z.number().int(), s: z.number().int() }), qualityCap: z.number().nullable() })),
    }),
  ),
  catalysts: z.array(z.object({ id: z.string(), label: z.string(), icon: z.string().nullable() })),
});
export type PlannerCatalog = z.infer<typeof plannerCatalogSchema>;

export const plannerPoolSchema = z.object({
  kind: z.literal("pool"),
  itemClass: plannerClassSchema,
  base: z.string(),
  families: z.array(
    z.object({
      family: z.string(),
      side: sideSchema,
      source: z.enum(["natural", "essence", "desecrated"]),
      faction: z.enum(["amanamu", "ulaman", "kurgal"]).nullable(),
      tiers: z.array(tierSchema).min(1),
      essences: z.array(z.object({ id: z.string(), label: z.string(), modId: z.string(), icon: z.string().nullable() })),
    }),
  ),
  /** The bone that desecrates this class: the desecrated-pool badges show its art. */
  bone: z.object({ id: z.string(), label: z.string(), icon: z.string().nullable() }),
  patch: z.object({ data: z.string(), repoe: z.string() }),
});
export type PlannerPool = z.infer<typeof plannerPoolSchema>;

export const plannerPoolQuerySchema = z.object({ itemClass: plannerClassSchema, base: z.string().trim().min(1).max(80) });
