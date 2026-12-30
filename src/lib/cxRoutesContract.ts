import { z } from "zod/v3";

/** GET /api/cx/routes — closed currency loops on the exchange, shared by the route and the strip that shows them. */
const currencySchema = z.enum(["DIVINE", "EXALT", "CHAOS"]);

export const cxRouteRowSchema = z.object({
  /** Our item id when the exchange item maps to a poe.ninja line, else null (still tradable). */
  itemId: z.string().nullable(),
  item: z.string(),
  icon: z.string().nullable(),
  from: currencySchema,
  to: currencySchema,
  /** Hours of the window that paid at least `minEdgePct`. */
  held6: z.number(),
  edgePct: z.number(),
  latestPct: z.number().nullable(),
  capUnitsPerHour: z.number(),
  capDivPerHour: z.number(),
  /** False when the item's own gold fee is unknown and so not in edgePct. */
  feeComplete: z.boolean(),
});
export type CxRouteRow = z.infer<typeof cxRouteRowSchema>;

export const cxRoutesResponseSchema = z.object({
  league: z.string(),
  minHeld: z.number(),
  /** The net % an hour needs to count as paid, and the hours counted — never hardcoded in the UI. */
  minEdgePct: z.number(),
  windowHours: z.number(),
  /** End of the newest stored hour (unix seconds); null when no fresh history is stored. */
  newestHour: z.number().nullable(),
  routes: z.array(cxRouteRowSchema),
});
export type CxRoutesResponse = z.infer<typeof cxRoutesResponseSchema>;
