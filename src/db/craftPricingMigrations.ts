import type Database from "better-sqlite3";

/**
 * craft_price_quotes: every trade2 price the craft engine asked for, kept as history. Kept out of
 * schema.sql (past the file-size cap) like cxMigrations; IF NOT EXISTS, so idempotent on every boot.
 *
 * The league is the first key column and every read names it, so a finished league simply becomes
 * history: nothing is overwritten and nothing is dropped. Rows are asks in Divine, with the rates
 * they were converted at. An `unknown` row records a search that found no reliable price; it has no
 * value at all, because a stored 0 would read as "worthless".
 */
export function ensureCraftPricingTables(conn: Database.Database): void {
  conn.exec(CRAFT_PRICE_QUOTES_SQL);
}

const CRAFT_PRICE_QUOTES_SQL = `
  CREATE TABLE IF NOT EXISTS craft_price_quotes (
    league TEXT NOT NULL CHECK (league <> ''),
    price_key TEXT NOT NULL,          -- core/craft/pricing/specs specKey
    captured_at INTEGER NOT NULL,     -- epoch ms of the search
    status TEXT NOT NULL CHECK (status IN ('priced', 'unknown')),
    value_div REAL CHECK (value_div > 0),
    low_div REAL CHECK (low_div > 0),
    high_div REAL CHECK (high_div > 0),
    sellers INTEGER NOT NULL CHECK (sellers >= 0),
    matched INTEGER NOT NULL CHECK (matched >= 0),
    depth INTEGER CHECK (depth >= 0),
    confidence TEXT CHECK (confidence IN ('high', 'medium', 'low')),
    reason TEXT NOT NULL,
    query_json TEXT NOT NULL CHECK (json_valid(query_json)),
    query_url TEXT,
    exalt_per_div REAL NOT NULL CHECK (exalt_per_div > 0),
    chaos_per_div REAL NOT NULL CHECK (chaos_per_div > 0),
    PRIMARY KEY (league, price_key, captured_at),
    CHECK ((status = 'priced') = (value_div IS NOT NULL)),
    CHECK ((value_div IS NULL) = (low_div IS NULL) AND (value_div IS NULL) = (high_div IS NULL)
      AND (value_div IS NULL) = (depth IS NULL) AND (value_div IS NULL) = (confidence IS NULL)),
    CHECK (value_div IS NULL OR (low_div <= value_div AND value_div <= high_div))
  ) WITHOUT ROWID;
`;
