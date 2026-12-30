import { createHmac, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod/v3";
import type { SearchSeen } from "../../core/craft/pricing/service";

/**
 * Raw market captures on disk, outside the repository. Listings are copied field by field: anything
 * that names a person (account, character, whisper, stash tab, tokens) is never written, and the
 * seller becomes a salted hash that only tells "same seller" from "another seller".
 */
const Mods = z.array(z.unknown()).optional();

const ItemSchema = z.object({
  baseType: z.string().optional(),
  typeLine: z.string().optional(),
  rarity: z.string().optional(),
  ilvl: z.number().optional(),
  identified: z.boolean().optional(),
  corrupted: z.boolean().optional(),
  duplicated: z.boolean().optional(),
  properties: z.array(z.unknown()).optional(),
  sockets: z.array(z.unknown()).optional(),
  implicitMods: Mods,
  explicitMods: Mods,
  craftedMods: Mods,
  fracturedMods: Mods,
  desecratedMods: Mods,
  runeMods: Mods,
  enchantMods: Mods,
  extended: z.record(z.unknown()).optional(),
  socketedItems: z.array(z.object({ typeLine: z.string().optional(), socket: z.number().optional() })).optional(),
});

const EntrySchema = z.object({
  id: z.string(),
  gone: z.boolean().optional(),
  listing: z.object({
    indexed: z.string().optional(),
    price: z.object({ amount: z.number(), currency: z.string() }).nullish(),
    fee: z.number().nullish(),
    account: z.object({ name: z.string() }).optional(),
  }),
  item: ItemSchema.optional(),
});

const StoredListingSchema = z.object({
  id: z.string(),
  sellerKey: z.string().nullable(),
  indexed: z.string().nullable(),
  price: z.object({ amount: z.number(), currency: z.string() }).nullable(),
  goldFee: z.number().nullable(),
  item: ItemSchema.nullable(),
});
export type StoredListing = z.infer<typeof StoredListingSchema>;

export const CaptureSchema = z.object({
  planId: z.string(),
  league: z.string(),
  use: z.string(),
  query: z.unknown(),
  searchId: z.string(),
  queryUrl: z.string(),
  capturedAt: z.string(),
  matched: z.number(),
  rates: z.object({ exaltPerDivine: z.number(), chaosPerDivine: z.number() }),
  quote: z.unknown(),
  listings: z.array(StoredListingSchema),
});
export type Capture = z.infer<typeof CaptureSchema>;

/** One fetch entry without anything personal; null when the entry is empty. */
export function anonymousListing(raw: unknown, salt: string): StoredListing | null {
  if (raw == null) return null;
  const e = EntrySchema.parse(raw); // zod drops every key not named above
  const account = e.listing.account?.name;
  return {
    id: e.id,
    sellerKey: account == null ? null : createHmac("sha256", salt).update(account).digest("hex").slice(0, 16),
    indexed: e.listing.indexed ?? null,
    price: e.listing.price ?? null,
    goldFee: e.listing.fee ?? null,
    item: e.item ?? null,
  };
}

/** trade2 marks a sold or pulled listing either with an empty slot or with `gone`. */
export function isGone(raw: unknown): boolean {
  if (raw == null) return true;
  const e = z.object({ gone: z.boolean().optional(), item: z.object({ gone: z.boolean().optional() }).optional() }).parse(raw);
  return e.gone === true || e.item?.gone === true;
}

export interface RawStore {
  readonly dir: string;
  readonly salt: string;
  saveCapture(planId: string, league: string, seen: SearchSeen): void;
  captures(): Capture[];
  /** Searches sent from this folder, over all runs. */
  searchesUsed(): number;
  chargeSearch(planId: string): void;
  write(path: string, value: unknown): string;
}

const LedgerSchema = z.object({ searches: z.array(z.object({ planId: z.string(), at: z.string() })) });
const stampOf = (ms: number): string => new Date(ms).toISOString().replace(/[:.]/g, "-");

function saltIn(dir: string): string {
  const path = join(dir, "seller-salt.txt");
  if (!existsSync(path)) writeFileSync(path, randomBytes(32).toString("hex"));
  return readFileSync(path, "utf8").trim();
}

export function openRawStore(dir: string): RawStore {
  const searches = join(dir, "searches");
  mkdirSync(searches, { recursive: true });
  const ledgerPath = join(dir, "ledger.json");
  const salt = saltIn(dir);
  const ledger = (): z.infer<typeof LedgerSchema> =>
    existsSync(ledgerPath) ? LedgerSchema.parse(JSON.parse(readFileSync(ledgerPath, "utf8"))) : { searches: [] };
  const write = (path: string, value: unknown): string => {
    const full = join(dir, path);
    writeFileSync(full, `${JSON.stringify(value, null, 1)}\n`);
    return full;
  };
  return {
    dir,
    salt,
    write,
    saveCapture(planId, league, seen) {
      const listings = seen.raw.map((r) => anonymousListing(r, salt)).filter((l): l is StoredListing => l != null);
      const { spec, searchId, queryUrl, matched, rates, quote } = seen;
      const capturedAt = new Date(seen.capturedAt).toISOString();
      const capture: Capture = { planId, league, use: spec.use, query: spec.query, searchId, queryUrl, capturedAt, matched, rates, quote, listings };
      write(join("searches", `${stampOf(seen.capturedAt)}_${planId}.json`), capture);
    },
    captures: () =>
      readdirSync(searches)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .map((f) => CaptureSchema.parse(JSON.parse(readFileSync(join(searches, f), "utf8")))),
    searchesUsed: () => ledger().searches.length,
    chargeSearch(planId) {
      const l = ledger();
      l.searches.push({ planId, at: new Date().toISOString() });
      write("ledger.json", l);
    },
  };
}
