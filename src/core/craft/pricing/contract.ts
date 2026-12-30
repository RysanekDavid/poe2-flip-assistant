import { z } from "zod/v3";

/**
 * The one price shape of the craft engine, for a currency, a base, a half-made or a finished item.
 * Everything is Divine per item. A price that is not known is `unknown` with a reason: never 0,
 * never another league's number and never an expired one.
 *
 * `trade` = completed exchange trades. `ask` = what sellers of listed items want, which is not
 * proof that anyone paid it. A caller must not present one as the other.
 */
export const PRICE_KINDS = ["trade", "ask"] as const;
export const PRICE_SOURCES = ["cx", "ninja", "trade2"] as const;
export const PRICE_CONFIDENCES = ["high", "medium", "low"] as const;
export type PriceKind = (typeof PRICE_KINDS)[number];
export type PriceSource = (typeof PRICE_SOURCES)[number];
export type PriceConfidence = (typeof PRICE_CONFIDENCES)[number];

const count = z.number().int().nonnegative();
const div = z.number().finite().positive();

const KnownPriceSchema = z.object({
  status: z.literal("priced"),
  league: z.string().min(1),
  value: div,
  low: div,
  high: div,
  /** Distinct sellers behind the price; null for exchange trades, which name no seller. */
  sellers: count.nullable(),
  /** Listings the search matched in total; null for exchange trades. */
  matched: count.nullable(),
  /** Listings buyable at up to DEPTH_BAND times `value`, among those read; null when not a listing price. */
  depth: count.nullable(),
  kind: z.enum(PRICE_KINDS),
  source: z.enum(PRICE_SOURCES),
  /** Epoch ms the market was in this state, not when we asked our own database. */
  capturedAt: z.number().int().nonnegative(),
  confidence: z.enum(PRICE_CONFIDENCES),
  /** One plain sentence: how the number came about. */
  reason: z.string().min(1),
  queryUrl: z.string().url().nullable(),
});

const UnknownPriceSchema = z.object({
  status: z.literal("unknown"),
  league: z.string().min(1),
  reason: z.string().min(1),
  sellers: count.nullable(),
  matched: count.nullable(),
  capturedAt: z.number().int().nonnegative().nullable(),
  queryUrl: z.string().url().nullable(),
});

export const PriceQuoteSchema = z
  .discriminatedUnion("status", [KnownPriceSchema, UnknownPriceSchema])
  .superRefine((q, ctx) => {
    if (q.status === "priced" && !(q.low <= q.value && q.value <= q.high)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `price range ${q.low}-${q.high} does not contain ${q.value}` });
    }
  });

export type KnownPrice = z.infer<typeof KnownPriceSchema>;
export type UnknownPrice = z.infer<typeof UnknownPriceSchema>;
export type PriceQuote = z.infer<typeof PriceQuoteSchema>;

/** A number somebody typed in or a seller said aloud: no market data, and always shown as an assumption. */
export interface AssumedPrice {
  status: "assumed";
  value: number;
  low: number;
  high: number;
  /** Whose assumption, or where it was heard. */
  reason: string;
}

export function unknownPrice(league: string, reason: string, seen: Partial<Omit<UnknownPrice, "status" | "league" | "reason">> = {}): UnknownPrice {
  return { status: "unknown", league, reason, sellers: null, matched: null, capturedAt: null, queryUrl: null, ...seen };
}

/** One notch less sure; `low` stays `low`. */
export function lowerConfidence(c: PriceConfidence): PriceConfidence {
  return c === "high" ? "medium" : "low";
}
