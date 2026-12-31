/* Trade › Prices › Overview: rates and their trends, the rise/fall/traded lists, category medians.
 * Pure, no DB and no network. Run: npm run test:market-league */
import assert from "node:assert/strict";
import { hasDayChanges, marketOverview, median, turnoverDivPerHour } from "../lib/marketOverview";
import type { MarketPriceItem, MarketPricesResponse } from "../lib/marketPricesContract";
import { trendLine } from "../lib/trendLine";

const pass = (what: string): void => console.log(`PASS  ${what}`);
const near = (got: number | null | undefined, want: number, what: string): void => {
  assert.ok(got != null && Math.abs(got - want) < 0.01, `${what}: got ${got}, want ${want}`);
};

function item(itemId: string, over: Partial<MarketPriceItem> = {}): MarketPriceItem {
  return {
    itemId, name: itemId, category: "Runes", railCategory: "Runes", icon: null, valueDiv: 1, valueAt: "2026-12-31 01:00:00",
    change24h: null, change7d: null, spark7d: null, trendAt: null, volumePerHour: 500, volumeSource: "cx", cxMidDiv: null, cxBand: null, ...over,
  };
}

function response(items: MarketPriceItem[]): MarketPricesResponse {
  return {
    league: "L", fetchedAt: null, cxHour: null, items,
    rates: { exPerDiv: 321, chaosPerDiv: 15.7, source: "cx", fetchedAt: null },
    categories: [{ type: "Runes", slug: "runes", label: "Runes", icon: null }, { type: "Idols", slug: "idols", label: "Idols", icon: null }],
  };
}

/** Real figures of 2026-12-31: Chaos +56.84% in Divine is poe.ninja's own "Divine −36.25%". */
function testTiles(): void {
  const chaos = item("chaos", { change24h: 25, change7d: 56.84, spark7d: [2.77, 66.12, 56.84] });
  const exalted = item("exalted", { change24h: 0, change7d: -10.37, spark7d: [-2.53, -20.33, -10.37] });
  const { tiles } = marketOverview(response([chaos, exalted]), "7d");
  const [ex, ch, cross] = tiles;
  assert.deepEqual(tiles.map((t) => `${t.base}/${t.quote}`), ["divine/exalted", "divine/chaos", "chaos/exalted"]);
  near(ch?.change7d, -36.24, "Divine in Chaos moves opposite to Chaos in Divine");
  near(ch?.change24h, -20, "Chaos +25% → Divine buys 20% fewer");
  near(ex?.change7d, 11.57, "Exalted −10.37% → Divine buys more of them");
  near(cross?.value, 321 / 15.7, "Chaos in Exalted from the two rates");
  near(cross?.change7d, (1.5684 / 0.8963 - 1) * 100, "Chaos in Exalted from both changes");
  assert.equal(ch?.line?.[0], 0, "a line starts where the 7 days start");
  near(ch?.line?.at(-1), ch?.change7d ?? NaN, "a line ends on the number beside it");
  const bare = marketOverview(response([]), "7d").tiles[0];
  assert.deepEqual([bare?.value, bare?.change7d, bare?.line], [321, null, null], "a rate without a trend is still a rate");
  assert.deepEqual(marketOverview({ ...response([]), rates: null }, "7d").tiles, [], "no rates → no tiles, never a made-up one");
  pass("tiles: changes are of the pair shown, lines agree with their numbers, unknown stays unknown");
}

function testLists(): void {
  const items = [
    item("up", { change24h: 10, change7d: -5 }),
    item("up-more", { change24h: 40, change7d: 1 }),
    item("down", { change24h: -30, change7d: 60 }),
    item("thin", { change24h: 900, change7d: 900, volumePerHour: 99 }),
    item("unknown", { valueDiv: null, change24h: 500 }),
    item("flat", { change24h: 0, change7d: 0, valueDiv: 10 }),
    item("chaos", { change24h: 70, change7d: 70, volumePerHour: 1e6 }),
  ];
  const ids = (list: MarketPriceItem[]): string[] => list.map((i) => i.itemId);
  const day = marketOverview(response(items), "24h");
  assert.deepEqual(ids(day.risers), ["up-more", "up"], "largest first; thin, unpriced and quote currencies stay out");
  assert.deepEqual(ids(day.fallers), ["down"]);
  assert.deepEqual(ids(marketOverview(response(items), "7d").risers), ["down", "up-more"], "the window picks the change");
  assert.equal(ids(day.traded)[0], "flat", "most traded counts worth, not pieces");
  assert.ok(!ids(day.traded).includes("chaos") && !ids(day.traded).includes("unknown"));
  assert.equal(turnoverDivPerHour(item("x", { valueDiv: 0.5, volumePerHour: 40 })), 20);
  assert.equal(turnoverDivPerHour(item("x", { volumePerHour: null })), null, "no volume → unknown, not 0");
  assert.equal(hasDayChanges(response([item("chaos", { change24h: 3 }), item("a")])), false, "first day of a league: 7 days only");
  pass("lists: liquid items only, sorted by the chosen window, unknown never ranks");
}

function testCategories(): void {
  const items = [
    ...[10, 20, 90].map((c, i) => item(`r${i}`, { change24h: c })),
    item("r-thin", { change24h: -99, volumePerHour: 19 }),
    item("i0", { railCategory: "Idols", change24h: 50, volumePerHour: 9000 }),
  ];
  const moves = marketOverview(response(items), "24h").categories;
  assert.deepEqual(moves.map((m) => [m.category.slug, m.change]), [["idols", null], ["runes", 20]], "by worth traded; a median needs three items");
  assert.equal(moves[1]?.turnover, 1519, "the category's trade counts every item");
  assert.deepEqual([median([]), median([3]), median([4, 1]), median([9, 1, 5])], [null, 3, 2.5, 5]);
  pass("categories: median of liquid items, none for a category with too few");
}

testTiles();
testLists();
testCategories();
assert.deepEqual([trendLine([]), trendLine([5, -2])], [[], [0, 5, -2]]);
