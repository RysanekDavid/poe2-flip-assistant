import { z } from "zod/v3";
import { OVERVIEW_WINDOWS } from "./marketOverview";
import { marketPriceItemSchema } from "./marketPricesContract";

/** GET /api/market/overview: the few numbers Home shows, so it need not load all ~600 prices. */
const finite = z.number().finite();

export const rateTileSchema = z.object({
  base: z.enum(["divine", "chaos"]),
  quote: z.enum(["exalted", "chaos"]),
  value: finite.positive(),
  change24h: finite.nullable(),
  change7d: finite.nullable(),
  line: z.array(finite).nullable(),
});

export const marketTodaySchema = z.object({
  league: z.string().min(1),
  /** What the rise/fall lists compare with: a day when we have yesterday's prices, else 7 days. */
  window: z.enum(OVERVIEW_WINDOWS),
  tiles: z.array(rateTileSchema),
  risers: z.array(marketPriceItemSchema),
  fallers: z.array(marketPriceItemSchema),
});
export type MarketToday = z.infer<typeof marketTodaySchema>;
