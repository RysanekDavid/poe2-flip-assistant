import assert from "node:assert/strict";
import axios, { AxiosError, type AxiosRequestConfig, type AxiosResponse } from "axios";
import { createSearch } from "../../api/tradeClient";
import { TradeAuthError, TradeHttpError, TradeRateLimitedError } from "../../api/tradeErrors";
import { createPublicTrade } from "../../api/tradePublic";
import type { PriceQuote } from "../../core/craft/pricing/contract";
import { createCraftPricing, type CraftPricing, type PricingDeps } from "../../core/craft/pricing/service";
import { baseSpec, finishedWeaponSpec, specKey, type PriceSpec } from "../../core/craft/pricing/specs";
import type { CxShadowPrice } from "../../core/cx/cxPricing";
import { ensureCraftPricingTables } from "../../db/craftPricingMigrations";
import { craftPriceHistory, insertCraftPrice, latestCraftPrice } from "../../db/craftPriceQueries";
import { storeShadowHour } from "../../db/cxShadowQueries";
import { getDb } from "../../db/database";
import { toSqliteTime } from "../../db/priceAtQueries";
import { fakeTrade, HOUR, LEAGUE, NOW, OTHER_LEAGUE, RATES, sellers, type FakeTrade } from "./pricingFixtures";

const START = NOW - 17 * 24 * HOUR;
const spec = (pdpsMin: number): PriceSpec => finishedWeaponSpec({ category: "weapon.bow", pdpsMin });

const desk = (trade: FakeTrade, over: Partial<PricingDeps> = {}): CraftPricing =>
  createCraftPricing({ league: LEAGUE, leagueStartMs: START, trade, rates: () => RATES, now: () => NOW, ...over });

const valueOf = (q: PriceQuote | undefined): number | null => (q?.status === "priced" ? q.value : null);

async function testStoredUntilStale(): Promise<void> {
  const trade = fakeTrade(sellers(4, 5, 6, 7, 8));
  const first = desk(trade);
  assert.match(first.stored(spec(400)).reason, /never searched/);
  const quote = await first.price(spec(400));
  assert.equal(valueOf(quote), 5);
  assert.equal(quote.queryUrl, `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(LEAGUE)}/search1`);
  assert.deepEqual(first.stored(spec(400)), quote, "what was stored is what was answered");
  const later = desk(trade, { now: () => NOW + 23 * HOUR });
  assert.equal(valueOf(await later.price(spec(400))), 5);
  assert.equal(trade.searches.length, 1, "a fresh price costs no search");
  const tooLate = desk(trade, { now: () => NOW + 25 * HOUR });
  const stale = tooLate.stored(spec(400));
  assert.equal(stale.status, "unknown", "an expired price is not a price");
  assert.match(stale.reason, /25\.0 h old, over the 24\.0 h limit/);
  await tooLate.price(spec(400));
  assert.equal(trade.searches.length, 2);
  assert.equal(craftPriceHistory(LEAGUE, specKey(spec(400))).length, 2, "a new price is a new row");
}

async function testLeaguesNeverMix(): Promise<void> {
  const old = fakeTrade(sellers(100, 100, 100));
  await desk(old, { league: OTHER_LEAGUE }).price(spec(410));
  assert.equal(old.searches[0]?.league, OTHER_LEAGUE, "the search goes to the league that was asked for");
  const current = desk(fakeTrade([]));
  assert.match(current.stored(spec(410)).reason, new RegExp(`never searched in ${LEAGUE}`));
  assert.equal((await current.price(spec(410))).status, "unknown");
  assert.equal(valueOf(latestCraftPrice(OTHER_LEAGUE, specKey(spec(410))) ?? undefined), 100, "the old league stays as history");
  assert.throws(() => desk(fakeTrade([]), { league: " " }), /no league given/);
}

async function testUnknownIsStoredWithoutValue(): Promise<void> {
  const trade = fakeTrade(sellers(3, 4), 2);
  const pricing = desk(trade);
  const quote = await pricing.price(spec(420));
  assert.equal(quote.status, "unknown");
  assert.deepEqual([quote.sellers, quote.matched], [2, 2]);
  const row = getDb().prepare("SELECT value_div, low_div, status FROM craft_price_quotes WHERE price_key = ?").get(specKey(spec(420)));
  assert.deepEqual(row, { value_div: null, low_div: null, status: "unknown" });
  await pricing.price(spec(420));
  assert.equal(trade.searches.length, 1, "a fresh 'too few sellers' is an answer and is not asked again");
  const insertZero = (): unknown =>
    getDb().prepare("UPDATE craft_price_quotes SET value_div = 0 WHERE price_key = ?").run(specKey(spec(420)));
  assert.throws(insertZero, /CHECK constraint/, "the table refuses a 0 price");
}

async function testBudget(): Promise<void> {
  const base = baseSpec({ baseType: "Warmonger Bow", rarity: "normal", ilvlMin: 81 });
  const deep = fakeTrade(sellers(...Array.from({ length: 30 }, (_, i) => i + 1)));
  assert.equal(valueOf(await desk(deep).price(base)), 3);
  assert.equal(deep.fetches, 1, "ten listings with enough sellers are enough for a base");
  await desk(deep).price(spec(430));
  assert.equal(deep.fetches, 3, "a sale price reads twenty");
  const parallel = fakeTrade(sellers(1, 2, 3));
  const pricing = desk(parallel);
  await Promise.all([pricing.price(spec(440)), pricing.price(spec(440))]);
  assert.equal(parallel.searches.length, 1, "the same question asked twice at once is one search");
  const noRates = fakeTrade(sellers(1, 2, 3));
  const q = await desk(noRates, { rates: () => null }).price(spec(450));
  assert.match(q.reason, /no fresh Exalted and Chaos rates/);
  assert.equal(noRates.searches.length, 0, "no search is spent on an answer that could not be read");
}

async function testFailureIsNotAPrice(): Promise<void> {
  const refused = new TradeHttpError("trade2 rate-limited (429).", 429);
  const trade: FakeTrade = { ...fakeTrade([]), search: () => Promise.reject(refused) };
  const pricing = desk(trade);
  await assert.rejects(pricing.price(spec(460)), refused);
  assert.equal(latestCraftPrice(LEAGUE, specKey(spec(460))), null, "an outage is not stored as 'no price'");
  await assert.rejects(pricing.price(spec(460)), refused, "and a failed job does not block the next try");
}

const HOUR_ID = NOW / 1000;
const digest = (exchangeId: string, priceDiv: number, units: number, hoursAgo = 0, method: CxShadowPrice["method"] = "direct"): CxShadowPrice => ({
  exchangeId, priceDiv, units, volumeDiv: priceDiv * units, method, legs: 1, tradedHour: HOUR_ID - hoursAgo * 3600,
});

function storeNinja(league: string, itemId: string, div: number, ageHours: number, volume: number | null = 500): void {
  getDb()
    .prepare("INSERT INTO price_snapshots (league, item_id, item_name, category, chaos_equiv, volume, fetched_at) VALUES (?, ?, ?, 'Currency', ?, ?, ?)")
    .run(league, itemId, itemId, div, volume, toSqliteTime(NOW - ageHours * HOUR));
}

function testMaterials(): void {
  storeShadowHour(LEAGUE, HOUR_ID - 3600, [digest("traded", 2, 300, 1), digest("old-trade", 5, 50, 1)], { unmappedIds: [] }, 0);
  storeShadowHour(LEAGUE, HOUR_ID, [digest("traded", 3, 100), digest("carried", 9, 0, 30, "carried")], { unmappedIds: [] }, 0);
  storeShadowHour(OTHER_LEAGUE, HOUR_ID, [digest("elsewhere", 7, 100)], { unmappedIds: [] }, 0);
  storeNinja(LEAGUE, "traded", 99, 0.5);
  storeNinja(LEAGUE, "carried", 8, 0.5);
  storeNinja(LEAGUE, "stale", 8, 30);
  storeNinja(LEAGUE, "zero", 0, 0.5);
  const ids = ["traded", "carried", "stale", "zero", "elsewhere", "divine"];
  const prices = desk(fakeTrade([])).materials(ids);
  const traded = prices.get("traded");
  assert.ok(traded?.status === "priced");
  assert.deepEqual([traded.value, traded.low, traded.high, traded.kind, traded.source, traded.sellers], [2.25, 2, 3, "trade", "cx", null], "volume-weighted, digest before poe.ninja");
  assert.equal(traded.capturedAt, NOW);
  const carried = prices.get("carried");
  assert.ok(carried?.status === "priced");
  assert.deepEqual([carried.value, carried.source], [8, "ninja"], "a carried digest price is no trade: poe.ninja answers");
  assert.match(prices.get("stale")?.reason ?? "", /30\.0 h old, over the 6\.0 h limit/);
  assert.equal(prices.get("zero")?.status, "unknown", "a 0 from the source is not a price");
  assert.match(prices.get("elsewhere")?.reason ?? "", new RegExp(`no poe.ninja price in ${LEAGUE}`), "another league's trade is never used");
  assert.equal(valueOf(prices.get("divine")), 1);
  const firstWeek = desk(fakeTrade([]), { leagueStartMs: NOW - 24 * HOUR, now: () => NOW + 3 * HOUR }).materials(["traded"]);
  assert.equal(firstWeek.get("traded")?.status, "unknown", "3 h old in week one is too old");
}

function testMigrationIsAdditive(): void {
  const count = (): unknown => getDb().prepare("SELECT COUNT(*) AS n FROM craft_price_quotes").get();
  const before = count();
  ensureCraftPricingTables(getDb());
  assert.deepEqual(count(), before, "a second migration run keeps every row");
  const quote = latestCraftPrice(LEAGUE, specKey(spec(400)));
  assert.ok(quote != null);
  const again = (): void => insertCraftPrice({ priceKey: specKey(spec(400)), quote, query: {}, rates: RATES });
  assert.throws(again, /UNIQUE/, "history rows are never overwritten");
}

type Transport = typeof axios.request;

async function withTransport(answer: (cfg: AxiosRequestConfig) => unknown, run: () => Promise<void>): Promise<AxiosRequestConfig[]> {
  const original = axios.request;
  const sent: AxiosRequestConfig[] = [];
  axios.request = (async (cfg: AxiosRequestConfig) => {
    sent.push(cfg);
    return { status: 200, headers: {}, data: answer(cfg) };
  }) as unknown as Transport;
  try {
    await run();
  } finally {
    axios.request = original;
  }
  return sent;
}

async function testAnonymousClient(): Promise<void> {
  const trade = createPublicTrade("test-price-check/1.0");
  assert.throws(() => createPublicTrade("  "), /User-Agent/);
  const sent = await withTransport(
    () => ({ id: "abc", result: ["x"], total: 1 }),
    async () => {
      await assert.rejects(trade.search("", {}), /no league given/);
      assert.deepEqual(await trade.search(OTHER_LEAGUE, spec(400).query), { id: "abc", ids: ["x"], total: 1 });
      // one shared per-IP budget: the cookie client must wait for the anonymous search just sent
      await assert.rejects(createSearch({}, "asc", { poesessid: "test-cookie" }), TradeRateLimitedError);
    },
  );
  assert.equal(sent.length, 1);
  assert.match(String(sent[0]?.url), new RegExp(`/search/poe2/${encodeURIComponent(OTHER_LEAGUE)}\\?`));
  assert.deepEqual(sent[0]?.headers, { "Content-Type": "application/json", "User-Agent": "test-price-check/1.0" }, "no cookie, nothing personal");
}

async function testAnonymousRefusal(): Promise<void> {
  const trade = createPublicTrade("test-price-check/1.0");
  const refuse = (): never => {
    throw new AxiosError("forbidden", "403", undefined, undefined, { status: 403, headers: {}, data: "" } as unknown as AxiosResponse);
  };
  const isRefusal = (e: unknown): boolean => e instanceof TradeHttpError && e.status === 403 && !(e instanceof TradeAuthError) && !/POESESSID/.test(e.message);
  await withTransport(refuse, () => assert.rejects(trade.fetchRaw(["x"], "abc"), isRefusal, "no advice about a cookie that does not exist"));
}

export async function runServiceTests(): Promise<void> {
  await testStoredUntilStale();
  await testLeaguesNeverMix();
  await testUnknownIsStoredWithoutValue();
  await testBudget();
  await testFailureIsNotAPrice();
  testMaterials();
  testMigrationIsAdditive();
  await testAnonymousClient();
  await testAnonymousRefusal();
  console.log("  ok — craft pricing service: age, leagues, unknown rows, budget, failures, materials, migration, anonymous client");
}
