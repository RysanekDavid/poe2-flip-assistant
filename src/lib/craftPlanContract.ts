import { z } from "zod/v3";
import { PlanDocumentSchema } from "../core/craft/engine/planDocument";

/** The body of GET /api/craft/plans, checked on both sides. Client-safe. */

const rate = z.number().finite().positive().nullable();

export const servedPlanSchema = z.object({
  document: PlanDocumentSchema,
  /** The plan's file name, which is how the whole of it is asked for. */
  file: z.string().min(1),
  /** False in the list, where a plan carries only what the first screen says about it: one step, no art. */
  whole: z.boolean(),
  /**
   * Exalted at the rate of the time the prices were taken, as the plan's money is; Chaos at today's,
   * as the budget typed in it is. Each falls back to the other time; null when neither is known.
   */
  chaosPerDivine: rate,
  exaltPerDivine: rate,
  /** Decides how old a price may be; null when the league's start is not dated, read as its first week. */
  leagueStartMs: z.number().int().nonnegative().nullable(),
  /** Material id → art. A material without art is simply absent. */
  icons: z.record(z.string(), z.string().url()),
  /** Material id → what it is and the game's own words on using it. */
  howTo: z.record(z.string(), z.object({ omen: z.boolean(), directions: z.string().nullable() })),
  /** Start id → trade site search for that base; absent where no search would ask for the right item. */
  links: z.record(z.string(), z.string().url()),
});
export type ServedPlan = z.infer<typeof servedPlanSchema>;

export const craftPlansResponseSchema = z.object({
  state: z.enum(["not-configured", "no-folder", "ready"]),
  /** The app's default league: a plan for another one must not pass for today's. */
  currentLeague: z.string().min(1),
  plans: z.array(servedPlanSchema),
  /** Files that could not be shown, by name. */
  broken: z.array(z.object({ file: z.string(), reason: z.string() })),
});
export type CraftPlansResponse = z.infer<typeof craftPlansResponseSchema>;

/** The body of a failed call. A server with no plan folder says so: only there is the planner simply off. */
export const craftPlansFailureSchema = z.object({ error: z.string(), configured: z.boolean() });
export type CraftPlansFailure = z.infer<typeof craftPlansFailureSchema>;
