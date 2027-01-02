/* Economy against a TEMP DB: the latest-row query, the response builder, the contract,
 * the category labels and the table's sort/filter rules. No network.
 * Run: npm run test:market-league (runWithTestEnv sets DB_PATH). */
import assert from "node:assert/strict";
import { CATEGORIES, type PricedItem } from "../api/types";
import { config } from "../config/env";
import type { CxMarketView } from "../core/cx/cxItemMarkets";
import type { CxItemStats } from "../core/cx/cxPersistence";
import { buildMarketPrices } from "../core/marketPrices";
import { getDb } from "../db/database";
import { getCurrencyDivMap, getMaterialPrices } from "../db/craftQueries";
import { dayBeforePrices, latestPriceRows, latestPriceRowsFor, latestSnapshotRows } from "../db/latestSnapshotQueries";
import { insertSnapshots, itemSpark, latestSnapshotPrices, latestSnapshots } from "../db/marketQueries";
import { toSqliteTime } from "../db/priceAtQueries";
import { ECONOMY_CATEGORIES, ITEM_CATEGORY_OVERRIDES, economyCategory, OTHER_CATEGORY } from "../lib/economyCategories";
import { fmtDivOrExRange } from "../lib/format";
import { marketPricesResponseSchema, type MarketPriceItem } from "../lib/marketPricesContract";
import { comparePrices, DEFAULT_PRICE_SORT, fmtChange, nextSort, openedBySearch, railCounts, visibleItems, watchPayload } from "../components/market/prices/pricesView";

if (!/scratchpad|tmp|temp/.test(config.dbPath)) {
  console.error(`refusing to run against ${config.dbPath} — point DB_PATH at a temp file.`);
  process.exit(1);
}

const pass = (what: string): void => console.log(`PASS  ${what}`);
const A = "League Alpha";
const B = "League Beta";

const priced = (itemId: string, category: string, baseValue: number, volume = 100, icon: string | null = `https://x/${itemId}.png`): PricedItem => ({
  itemId,
  itemName: itemId.replace(/-/g, " "),
  category,
  baseValue,
  volume,
  change7d: 5,
  spark7d: [0, 2, 5],
  icon,
});

function testCategories(): void {
  // One-way on purpose: a retired type keeps its label (its rows outlive the poller change), so
  // the label list may be a superset of what is polled today.
  for (const { type } of CATEGORIES) assert.ok(economyCategory(type), `polled poe.ninja type "${type}" has a label`);
  assert.equal(new Set(ECONOMY_CATEGORIES.map((c) => c.type)).size, ECONOMY_CATEGORIES.length, "one label per type");
  const slugs = [...ECONOMY_CATEGORIES, OTHER_CATEGORY].map((c) => c.slug);
  assert.equal(new Set(slugs).size, slugs.length, "slugs are unique, Other included");
  assert.equal(economyCategory(OTHER_CATEGORY.type), null, "Other is not a labelled poe.ninja type");
  assert.equal(economyCategory("Breach")?.label, "Catalysts");
  assert.equal(economyCategory("Ritual")?.label, "Omens");
  assert.equal(economyCategory("Tattoos"), null);
  pass("categories: every polled type labelled (retired labels allowed), unique slugs, unlabelled → null");
}

function seed(): void {
  const db = getDb();
  db.exec("DELETE FROM price_snapshots; DELETE FROM item_spark;");
  insertSnapshots(A, [priced("divine", "Currency", 1, 5000), priced("exalted", "Currency", 0.004, 900), priced("omen-of-chance", "Ritual", 9, 0)]);
  insertSnapshots(B, [priced("divine", "Currency", 1), priced("exalted", "Currency", 0.9)]);
  // A second, newer row for exalted in A: the query must read it, not the first one.
  db.prepare("UPDATE price_snapshots SET fetched_at = datetime('now', '-2 hours') WHERE league = ?").run(A);
  insertSnapshots(A, [priced("exalted", "Currency", 0.005, 1000), priced("unpriced-thing", "Currency", 0, 0, null)]);
}

function testLatestRows(): void {
  seed();
  const rows = latestPriceRows(A);
  const byId = new Map(rows.map((r) => [r.itemId, r]));
  assert.deepEqual([...byId.keys()].sort(), ["divine", "exalted", "omen-of-chance", "unpriced-thing"], "league-scoped, one row per item");
  assert.equal(byId.get("exalted")?.baseValue, 0.005, "the newest snapshot wins");
  assert.deepEqual(byId.get("divine")?.spark7d, [0, 2, 5], "spark joined from item_spark");
  assert.ok(byId.get("divine")?.trendAt, "trend age carried");
  const legacy = new Map(latestSnapshots(A).map((r) => [r.itemId, r.baseValue]));
  for (const r of rows) assert.equal(r.baseValue, legacy.get(r.itemId), `${r.itemId}: same value as latestSnapshots`);
  assert.equal(latestPriceRows("No Such League").length, 0);
  pass("latestPriceRows: league-scoped, newest row per item, spark + ages, agrees with latestSnapshots");
}

/**
 * Every current-price reader resolves "latest" the same way: newest fetched_at, ties → higher id.
 * The seeded rows make the old MAX(id) rule disagree (a backfilled row with an older stamp has the
 * higher id), so a reader still on MAX(id) fails here.
 */
const minutesAgo = (min: number): string => toSqliteTime(Date.now() - min * 60_000);

function putSnapshot(itemId: string, category: string, baseValue: number, fetchedAt: string): void {
  getDb()
    .prepare("INSERT INTO price_snapshots (league, item_id, item_name, category, chaos_equiv, volume, icon, fetched_at) VALUES (?, ?, ?, ?, ?, 1, NULL, ?)")
    .run(A, itemId, itemId.replace(/-/g, " "), category, baseValue, fetchedAt);
}

function testReadersAgree(): void {
  getDb().exec("DELETE FROM price_snapshots; DELETE FROM item_spark;");
  // Inside the 55-min heartbeat, so the dedupe below compares prices rather than re-writing on age.
  const recent = minutesAgo(10);
  putSnapshot("regal", "Currency", 0.02, recent);
  putSnapshot("regal", "Currency", 0.01, minutesAgo(180)); // backfill: higher id, older stamp
  putSnapshot("alch", "Currency", 0.03, recent);
  putSnapshot("alch", "Currency", 0.04, recent); // same stamp: higher id wins
  const want = new Map([["regal", 0.02], ["alch", 0.04]]);
  const readers: Array<[string, Map<string, number>]> = [
    ["latestPriceRows", new Map(latestPriceRows(A).map((r) => [r.itemId, r.baseValue]))],
    ["latestPriceRowsFor", new Map(latestPriceRowsFor(A, ["regal", "alch", "missing"]).map((r) => [r.itemId, r.baseValue]))],
    ["latestSnapshots", new Map(latestSnapshots(A).map((r) => [r.itemId, r.baseValue]))],
    ["latestSnapshotPrices", new Map(latestSnapshotPrices(A).map((r) => [r.itemId, r.baseValue]))],
    ["getCurrencyDivMap", getCurrencyDivMap(A)],
    ["getMaterialPrices", new Map([...getMaterialPrices(A, ["regal", "alch"])].map(([id, m]) => [id, m.priceDiv]))],
    ["latestSnapshotRows", new Map(latestSnapshotRows(A).map((r) => [r.itemId, r.baseValue]))],
    ["itemSpark", new Map(["regal", "alch"].map((id) => [id, itemSpark(A, id).baseValue ?? -1]))],
  ];
  for (const [name, got] of readers) assert.deepEqual(got, want, `${name} picks max(fetched_at), tie → id DESC`);
  assert.deepEqual(latestPriceRowsFor(A, []), []);
  pass("latest-row readers agree: max(fetched_at) wins over MAX(id), equal stamps → higher id");
  testWritePathAgrees();
}

/** The insert dedupe reads the same latest row, and getCurrencyDivMap filters on THAT row's category. */
function testWritePathAgrees(): void {
  assert.equal(insertSnapshots(A, [priced("regal", "Currency", 0.02, 100, null)]), 0, "the max(fetched_at) price is no change → 0 rows");
  assert.equal(insertSnapshots(A, [priced("regal", "Currency", 0.01, 100, null)]), 1, "the MAX(id) backfill price is a real change → 1 row");
  putSnapshot("shifter", "Currency", 0.5, minutesAgo(120));
  putSnapshot("shifter", "Fragments", 0.6, minutesAgo(5));
  assert.equal(latestSnapshotRows(A).find((r) => r.itemId === "shifter")?.category, "Fragments");
  assert.ok(!getCurrencyDivMap(A).has("shifter"), "dropped when the newest row is not Currency");
  pass("write path agrees: dedupe reads max(fetched_at); getCurrencyDivMap drops an item whose newest row left Currency");
}

/**
 * One corrupt item_spark row must not stop the poller or blank the price-only readers; readers
 * that render the spark still fail loudly and name the item. An orphan spark (no snapshot left in
 * retention) is not served as a current trend.
 */
function testSparkBlastRadius(): void {
  const db = getDb();
  db.prepare("UPDATE item_spark SET spark_7d = '{broken' WHERE league = ? AND item_id = 'regal'").run(A);
  assert.equal(insertSnapshots(A, [priced("alch", "Currency", 0.05)]), 1, "the write path ignores item_spark");
  assert.ok(latestSnapshotPrices(A).some((r) => r.itemId === "regal"), "price-only readers still answer");
  assert.ok(getCurrencyDivMap(A).has("regal"));
  assert.throws(() => latestPriceRows(A), /spark_7d for regal is not valid JSON/);
  assert.throws(() => itemSpark(A, "regal"), /spark_7d for regal/);
  db.prepare("INSERT INTO item_spark (league, item_id, spark_7d, change_7d, updated_at) VALUES (?, 'ghost', '[1,2]', 9, CURRENT_TIMESTAMP)").run(A);
  assert.deepEqual(itemSpark(A, "ghost"), { spark7d: null, change7d: null, baseValue: null }, "orphan spark: no current row, no trend");
  db.exec("DELETE FROM item_spark;");
  pass("corrupt spark: write path + price-only readers unaffected, spark readers throw with the item id; orphan spark hidden");
}

function cxView(): CxMarketView {
  const stats = { newestHour: 1_790_000_000, midDiv: 0.0051, bandDiv: { low: 0.005, high: 0.0052 }, marketUnitsPerHour: 4200, edge: null, issue: null, rawNetPct: null };
  return { newestHour: 1_790_000_000, byItemId: new Map<string, CxItemStats>([["exalted", stats]]), coverage: { cxItems: 1, mapped: 1, unnamed: 0, unmatched: 0, ambiguous: 0 } };
}

function testBuilder(): void {
  seed();
  const rates = { rates: { exaltPerDivine: 200, chaosPerDivine: 40 }, source: "cx" as const, fetchedAt: "2026-09-29 10:00:00" };
  const body = marketPricesResponseSchema.parse(buildMarketPrices({ league: A, rows: latestPriceRows(A), dayBefore: dayBeforePrices(A), cx: cxView(), rates }));
  const item = (id: string): MarketPriceItem => {
    const found = body.items.find((i) => i.itemId === id);
    assert.ok(found, id);
    return found;
  };
  assert.equal(item("divine").valueDiv, 1, "Divine per item, never inverted");
  assert.equal(item("exalted").valueDiv, 0.005, "a sub-Div value stays sub-Div (not 1/x)");
  assert.equal(item("unpriced-thing").valueDiv, null, "value 0 = unpriced, never 0");
  assert.deepEqual([item("unpriced-thing").volumePerHour, item("unpriced-thing").volumeSource], [null, null], "no volume stays null");
  assert.deepEqual([item("exalted").volumePerHour, item("exalted").volumeSource], [4200, "cx"], "exchange flow wins");
  assert.deepEqual([item("exalted").cxMidDiv, item("exalted").cxBand], [0.0051, { low: 0.005, high: 0.0052 }]);
  assert.deepEqual([item("divine").volumePerHour, item("divine").volumeSource], [5000, "ninja"], "ninja volume ÷ value, marked ninja");
  assert.equal(item("omen-of-chance").volumePerHour, null, "ninja volume 0 = unknown");
  assert.equal(body.cxHour, 1_790_000_000);
  assert.deepEqual(body.rates, { exPerDiv: 200, chaosPerDiv: 40, source: "cx", fetchedAt: "2026-09-29 10:00:00" });
  const currency = body.categories.find((c) => c.type === "Currency");
  assert.deepEqual([currency?.icon, currency?.label], ["https://x/divine.png", "Currency"], "curated icon");
  assert.equal(body.items.filter((i) => i.railCategory === "Currency").length, 3);
  assert.equal(body.categories.find((c) => c.type === "Ritual")?.icon, "https://x/omen-of-chance.png", "fallback: priciest item's icon");
  assert.equal(body.categories.length, ECONOMY_CATEGORIES.length, "empty categories stay listed");
  assert.ok(body.fetchedAt !== null && body.fetchedAt >= item("divine").valueAt, "fetchedAt = newest value row");
  const none = marketPricesResponseSchema.parse(buildMarketPrices({ league: "Empty", rows: [], dayBefore: new Map(), cx: null, rates: null }));
  assert.deepEqual([none.fetchedAt, none.rates, none.cxHour, none.items.length], [null, null, null, 0]);
  testRegrouped();
  testUnlabelledType();
  pass("buildMarketPrices: Divine per item, unknown = null, cx flow wins, curated/fallback art, contract round-trip");
}

/** Omen of Light is listed with the bones, while poe.ninja's own type stays for the watchlist. */
function testRegrouped(): void {
  const first = latestPriceRows(A)[0]!;
  const rows = ["omen-of-light", "omen-of-whittling"].map((itemId) => ({ ...first, itemId, category: "Ritual", icon: `https://x/${itemId}.png` }));
  const body = buildMarketPrices({ league: A, rows, dayBefore: new Map(), cx: null, rates: null });
  assert.deepEqual(body.items.map((i) => i.railCategory), ["Abyss", "Ritual"]);
  assert.equal(watchPayload(body.items[0]!).category, "Ritual", "the watchlist keeps the ninja type");
  for (const c of ECONOMY_CATEGORIES) {
    const home = c.iconItemId === null ? undefined : ITEM_CATEGORY_OVERRIDES.get(c.iconItemId);
    assert.ok(home === undefined || home === c.type, `${c.label} takes its picture from an item it still holds`);
  }
}

/** An unlabelled stored type must not 500 the route: it lands under Other with one warning per type. */
function testUnlabelledType(): void {
  const first = latestPriceRows(A)[0]!;
  const strays = [
    { ...first, itemId: "stray-a", category: "Tattoos" },
    { ...first, itemId: "stray-b", category: "Tattoos" },
  ];
  const warnings: string[] = [];
  const realWarn = console.warn;
  console.warn = (...args: unknown[]) => void warnings.push(args.map(String).join(" "));
  try {
    const twice = [0, 1].map(() => marketPricesResponseSchema.parse(buildMarketPrices({ league: A, rows: strays, dayBefore: new Map(), cx: null, rates: null })));
    const body = twice[1]!;
    assert.deepEqual(body.items.map((i) => [i.category, i.railCategory]), [["Tattoos", "Other"], ["Tattoos", "Other"]], "real type kept");
    assert.deepEqual(body.categories.filter((c) => c.type === OTHER_CATEGORY.type).map((c) => c.label), ["Other"]);
    assert.equal(railCounts(body.items, { query: "", movers: false, liquid: false }).byCategory.get(OTHER_CATEGORY.type), 2);
    assert.equal(watchPayload(body.items[0]!).category, "Tattoos", "the watchlist gets the ninja type, never the Other bucket");
  } finally {
    console.warn = realWarn;
  }
  assert.equal(warnings.length, 1, `one warning per unlabelled type, got ${JSON.stringify(warnings)}`);
  assert.match(warnings[0]!, /"Tattoos"/);
  const clean = buildMarketPrices({ league: A, rows: latestPriceRows(A), dayBefore: new Map(), cx: null, rates: null });
  assert.ok(!clean.categories.some((c) => c.type === OTHER_CATEGORY.type), "Other is hidden while empty");
}

function row(itemId: string, category: string, valueDiv: number | null, change7d: number | null, volumePerHour: number | null): MarketPriceItem {
  return { itemId, name: itemId, category, railCategory: category, icon: null, valueDiv, valueAt: "2026-09-29 10:00:00", change24h: null, change7d, spark7d: null, trendAt: null, volumePerHour, volumeSource: volumePerHour === null ? null : "cx", cxMidDiv: null, cxBand: null };
}

/** An overview row opens its item by name: the exact name must win over names that contain it, and over old chips. */
function testNamedSearch(): void {
  const named = (id: string, name: string, change7d: number) => ({ ...row(id, "Fragments", 5, change7d, 50), name });
  const items = [named("splinter", "Simulacrum Splinter", 40), named("simulacrum", "Simulacrum", 5)];
  const filter = { category: "", query: "simulacrum", movers: false, liquid: false };
  const found = visibleItems(items, filter, DEFAULT_PRICE_SORT);
  assert.deepEqual(found.map((i) => i.itemId), ["simulacrum", "splinter"], "the exact name comes first");
  assert.equal(openedBySearch(found, "simulacrum")?.itemId, "simulacrum");
  assert.equal(openedBySearch(found, "simul"), undefined, "a partial search with two matches opens nothing");
  assert.equal(openedBySearch(found.slice(1), "splint")?.itemId, "splinter", "a lone match opens");
  assert.equal(openedBySearch(found, " "), undefined);
  const chipped = { ...filter, movers: true };
  assert.equal(visibleItems(items, chipped, DEFAULT_PRICE_SORT).length, 2, "a chip never hides the item asked for by name");
  assert.equal(railCounts(items, chipped).matches, 2, "and the rail counts the same rows");
  const divine = { ...row("divine", "Currency", 1, -36, 50), change24h: 0 };
  const other = { ...row("x", "Currency", 1, -50, 50), change24h: -9 };
  const all = { category: "Currency", query: "", movers: false, liquid: false };
  assert.deepEqual(visibleItems([divine, other], all, { key: "day", dir: "desc" }).map((i) => i.itemId), ["x", "divine"], "Divine has no change in Divine to rank");
  assert.deepEqual(visibleItems([divine, other], { ...all, movers: true }, DEFAULT_PRICE_SORT).map((i) => i.itemId), ["x"]);
}

function testView(): void {
  const items = [row("a", "Currency", 2, 30, 50), row("b", "Currency", null, null, null), row("c", "Currency", 0.1, -25, 5), row("d", "Runes", 7, 1, 20)];
  const ids = (list: MarketPriceItem[]) => list.map((i) => i.itemId);
  const base = { category: "Currency", query: "", movers: false, liquid: false };
  assert.deepEqual(ids(visibleItems(items, base, { key: "value", dir: "desc" })), ["a", "c", "b"], "value desc, unpriced last");
  assert.deepEqual(ids(visibleItems(items, base, { key: "value", dir: "asc" })), ["c", "a", "b"], "unpriced last ascending too");
  assert.deepEqual(ids(visibleItems(items, { ...base, movers: true }, { key: "change", dir: "desc" })), ["a", "c"], "movers = |7d| ≥ 20%");
  assert.deepEqual(ids(visibleItems(items, { ...base, liquid: true }, { key: "volume", dir: "desc" })), ["a"], "liquid = trades for ≥ 20 div an hour");
  assert.deepEqual(ids(visibleItems(items, { ...base, query: "d" }, { key: "name", dir: "asc" })), ["d"], "search spans every category");
  assert.equal(comparePrices(items[1]!, items[1]!, { key: "volume", dir: "desc" }), 0);
  assert.deepEqual(nextSort({ key: "value", dir: "desc" }, "value"), { key: "value", dir: "asc" });
  assert.deepEqual(nextSort({ key: "value", dir: "desc" }, "name"), { key: "name", dir: "asc" });
  assert.deepEqual([fmtChange(12.4), fmtChange(-3.46), fmtChange(0), fmtChange(1040)], ["+12%", "−3.5%", "0%", "+1,040%"]);
  assert.equal(fmtDivOrExRange(0.95, 1.1, 200), "0.95 div – 1.1 div", "a band straddling 1 div stays in div");
  assert.equal(fmtDivOrExRange(0.05, 0.08, 200), "10 ex – 16 ex", "a sub-div band reads in ex");
  assert.equal(fmtDivOrExRange(0.05, 0.08, 0), "0.05 div – 0.08 div", "no rate: div with 2 significant digits");
  const moversCounts = railCounts(items, { query: "", movers: true, liquid: false });
  assert.deepEqual([moversCounts.byCategory.get("Currency"), moversCounts.byCategory.get("Runes")], [2, undefined], "rail counts follow the chips");
  assert.equal(moversCounts.byCategory.get("Currency"), visibleItems(items, { ...base, movers: true }, DEFAULT_PRICE_SORT).length, "count = rows a click shows");
  assert.equal(railCounts(items, { query: "a", movers: false, liquid: true }).matches, 1, "search matches under the chips");
  testNamedSearch();
  pass("pricesView: nulls sink both ways, movers/liquid filters, cross-category search, sort toggles, rail counts");
}

/** Yesterday's price is the last one at least 24 h older than the item's newest, never a guess from further away. */
function testDayBefore(): void {
  getDb().exec("DELETE FROM price_snapshots; DELETE FROM item_spark;");
  const hoursAgo = (h: number): string => minutesAgo(h * 60);
  putSnapshot("riser", "Currency", 2, hoursAgo(0));
  putSnapshot("riser", "Currency", 1.9, hoursAgo(23)); // too young to be "a day ago"
  putSnapshot("riser", "Currency", 1.6, hoursAgo(25));
  putSnapshot("riser", "Currency", 9, hoursAgo(27)); // older than the one that already answers
  putSnapshot("stalled", "Currency", 3, hoursAgo(10)); // the poller stopped: still one day apart
  putSnapshot("stalled", "Currency", 4, hoursAgo(35));
  putSnapshot("new", "Currency", 5, hoursAgo(0));
  putSnapshot("gap", "Currency", 6, hoursAgo(0));
  putSnapshot("gap", "Currency", 1, hoursAgo(40)); // 40 h ago is not "a day ago"
  assert.deepEqual(dayBeforePrices(A), new Map([["riser", 1.6], ["stalled", 4]]));
  const body = marketPricesResponseSchema.parse(buildMarketPrices({ league: A, rows: latestPriceRows(A), dayBefore: dayBeforePrices(A), cx: null, rates: null }));
  const day = new Map(body.items.map((i) => [i.itemId, i.change24h]));
  assert.ok(Math.abs((day.get("riser") ?? 0) - 25) < 1e-9, "2 against 1.6 = +25%");
  assert.ok(Math.abs((day.get("stalled") ?? 0) + 25) < 1e-9, "3 against 4 = −25%");
  assert.deepEqual([day.get("new"), day.get("gap")], [null, null], "no price a day ago → unknown, not 0%");
  pass("24-hour change: last price ≥ 24 h older than the newest, unknown when there is none");
}

testDayBefore();
testCategories();
testLatestRows();
testBuilder();
testReadersAgree();
testSparkBlastRadius();
testView();
