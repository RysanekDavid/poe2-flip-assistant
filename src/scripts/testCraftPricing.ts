/* Craft price service (core/craft/pricing): ask filtering, buy and sell estimates, quality steps,
 * exchange materials, storage by league and age, the anonymous trade client and the anonymised raw
 * captures. Against a TEMP DB, synthetic listings, NO NETWORK.
 * Run: npm run test:craft-pricing (runWithTestEnv.ts sets DB_PATH). */
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { parseListing, type Listing } from "../api/tradeListing";
import { config } from "../config/env";
import { usableAsks } from "../core/craft/pricing/asks";
import type { KnownPrice, PriceQuote } from "../core/craft/pricing/contract";
import { estimatePrice, quantile, type PriceUse } from "../core/craft/pricing/estimate";
import { maxPriceAgeMs } from "../core/craft/pricing/freshness";
import { baseSpec, finishedWeaponSpec, specKey, WEAPON_STATS } from "../core/craft/pricing/specs";
import { priceAtStep } from "../core/craft/pricing/steps";
import { sitePhysicalDps } from "../core/craft/pricing/weaponDps";
import { runCaptureTests } from "./pricing/captureCases";
import { HOUR, LEAGUE, NOW, OTHER_LEAGUE, RATES, rawListing, sellers, type FakeAsk } from "./pricing/pricingFixtures";
import { runServiceTests } from "./pricing/serviceCases";

if (!/scratchpad|tmp|temp/.test(config.dbPath)) {
  console.error(`refusing to run against ${config.dbPath} — point DB_PATH at a temp file.`);
  process.exit(1);
}
// A leftover file from an earlier run would answer "never searched" questions with old prices.
for (const suffix of ["", "-wal", "-shm"]) rmSync(`${config.dbPath}${suffix}`, { force: true });

const listings = (asks: readonly FakeAsk[]): Listing[] => asks.map((a) => parseListing(rawListing(a))).filter((l): l is Listing => l != null);

const estimate = (use: PriceUse, asks: readonly FakeAsk[], matched = asks.length): PriceQuote =>
  estimatePrice(use, usableAsks(listings(asks), RATES), { league: LEAGUE, capturedAt: NOW, matched, queryUrl: null });

function priced(q: PriceQuote): KnownPrice {
  assert.equal(q.status, "priced", q.reason);
  if (q.status !== "priced") throw new Error("unreachable");
  return q;
}

function near(actual: number, expected: number, tolerance = 1e-9): void {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.abs(expected), `${actual} is not ${expected}`);
}

function testPriceFixing(): void {
  // three whisper listings at 0.05 div never answer: they must not move the price
  const bait: FakeAsk[] = [1, 2, 3].map((i) => ({ seller: `fixer-${i}`, amount: 1, currency: "chaos", instant: false }));
  const honest = sellers(5, 6, 6, 7, 8);
  assert.deepEqual({ ...priced(estimate("sell", [...bait, ...honest])), reason: "" }, { ...priced(estimate("sell", honest, 8)), reason: "" });
  assert.match(estimate("sell", [...bait, ...honest]).reason, /3 dropped: 3 not instant buyout/);
  // one instant listing far under the market is real, but it is one listing: not the price of the next base
  const buy = priced(estimate("buy", [{ seller: "typo", amount: 1, currency: "exalted" }, ...honest]));
  assert.deepEqual([buy.low, buy.value], [5, 6], "second and third cheapest seller");
}

function testOneSellerManyListings(): void {
  const shop: FakeAsk[] = Array.from({ length: 12 }, () => ({ seller: "shop", amount: 1 }));
  const q = estimate("sell", [...shop, ...sellers(10)], 13);
  assert.equal(q.status, "unknown", "one shop and one other seller are two sellers, however many listings");
  assert.equal(q.sellers, 2);
  const three = priced(estimate("sell", [...shop, ...sellers(10, 11)]));
  assert.equal(three.sellers, 3);
  near(three.value, 5.5); // 1, 10, 11: a quarter of the way in
  assert.equal(three.depth, 0 + 12, "depth counts listings, the price counts sellers");
}

function testThinMarket(): void {
  for (const use of ["buy", "sell"] as const) {
    for (const asks of [[], sellers(3), sellers(3, 4)]) {
      const q = estimate(use, asks);
      assert.equal(q.status, "unknown");
      assert.match(q.reason, new RegExp(`only ${asks.length} usable seller`));
      assert.equal("value" in q, false, "unknown carries no number at all, not 0");
    }
  }
  assert.equal(priced(estimate("sell", sellers(3, 4, 5))).confidence, "low");
  assert.equal(priced(estimate("sell", sellers(...Array(15).fill(4) as number[]))).confidence, "high");
  assert.equal(priced(estimate("sell", sellers(...Array(15).fill(4) as number[]), 4121)).confidence, "medium", "a very broad search is never high");
  assert.equal(priced(estimate("sell", sellers(1, 1, 1, 1, 9, 9, 9, 9))).confidence, "low", "a wide range is low");
}

function testMixedCurrencies(): void {
  const q = priced(
    estimate("sell", [
      { seller: "a", amount: 1000, currency: "exalted" }, // 2.5 div
      { seller: "b", amount: 60, currency: "chaos" }, // 3 div
      { seller: "c", amount: 4 },
      { seller: "d", amount: 1, currency: "mirror" },
      { seller: "e", amount: 5, currency: "annul" },
      { seller: "f", amount: 1, mirrored: true },
    ]),
  );
  near(q.value, 2.75);
  assert.equal(q.sellers, 3);
  assert.match(q.reason, /3 dropped: 2 in an unusable currency, 1 mirrored/);
}

function testQuantileAndSample(): void {
  assert.equal(quantile([1, 2, 3, 4, 5], 0.25), 2);
  near(quantile([1, 2], 0.25), 1.25);
  assert.throws(() => quantile([], 0.5), /empty/);
  const many = priced(estimate("sell", sellers(...Array.from({ length: 30 }, (_, i) => i + 1))));
  assert.equal(many.sellers, 20, "only the 20 cheapest listings are read");
}

const step = (at: number, value: number, confidence: KnownPrice["confidence"] = "high", league = LEAGUE): { at: number; quote: KnownPrice } => ({
  at,
  quote: { ...priced(estimate("sell", sellers(1, 1, 1))), league, value, low: value * 0.8, high: value * 1.5, confidence },
});
const gap = (at: number): { at: number; quote: PriceQuote } => ({ at, quote: estimate("sell", sellers(9)) });

function testSteps(): void {
  const steps = [step(450, 4), step(500, 9), gap(550), step(600, 36, "medium")];
  assert.equal(priced(priceAtStep(LEAGUE, steps, 500)).value, 9, "a measured step is returned as measured");
  const mid = priced(priceAtStep(LEAGUE, steps, 475));
  near(mid.value, 6);
  assert.equal(mid.confidence, "medium", "one notch under the weaker neighbour");
  assert.match(mid.reason, /interpolated between the 450\+ and 500\+/);
  const overGap = priced(priceAtStep(LEAGUE, steps, 550));
  near(overGap.value, 18);
  assert.equal(overGap.confidence, "low", "an unpriced step is bridged by its priced neighbours");
  const top = priced(priceAtStep(LEAGUE, steps, 700));
  assert.deepEqual([top.value, top.confidence], [36, "low"], "never extrapolated upwards");
  assert.equal(priceAtStep(LEAGUE, steps, 400).status, "unknown", "nor downwards");
  assert.equal(priceAtStep(LEAGUE, [gap(400), gap(500)], 450).status, "unknown");
  assert.throws(() => priceAtStep(LEAGUE, [step(400, 1), step(500, 2, "high", OTHER_LEAGUE)], 450), /mix leagues/);
}

function testBetterItemCapsWorse(): void {
  const steps = [step(400, 12), step(500, 10)];
  const q = priced(priceAtStep(LEAGUE, steps, 400));
  assert.equal(q.value, 10, "a 500+ bow for 10 div means nobody pays 12 for a 400+ one");
  assert.ok(q.low <= q.value && q.value <= q.high);
  near(priced(priceAtStep(LEAGUE, steps, 450)).value, 10);
}

/** Bows listed on 2026-12-29 with the site's own number (item.extended.pdps). */
function testSiteDps(): void {
  const warmonger = { physicalMin: 56, physicalMax: 84, attackTimeMs: 833 };
  const obliterator = { physicalMin: 49, physicalMax: 91, attackTimeMs: 870 };
  const none = { physicalPct: 0, flatMin: 0, flatMax: 0, attackSpeedPct: 0, runePhysicalPct: 0, quality: 0 };
  // magic, 156%, no quality: the site already counts 20%
  near(sitePhysicalDps(warmonger, { ...none, physicalPct: 156 }), 258, 0.005);
  // rare, 20% quality: 153% + 36% from runes, adds 20-29, 15% attack speed
  near(sitePhysicalDps(warmonger, { physicalPct: 153, flatMin: 20, flatMax: 29, attackSpeedPct: 15, runePhysicalPct: 36, quality: 20 }), 452.64, 0.005);
  // rare, no quality: 141% + 36% from runes, adds 24-41, 17% attack speed
  near(sitePhysicalDps(obliterator, { physicalPct: 141, flatMin: 24, flatMax: 41, attackSpeedPct: 17, runePhysicalPct: 36, quality: 0 }), 460.35, 0.005);
  // rare, 26% quality: above 20% the bow keeps its own quality
  near(sitePhysicalDps(warmonger, { physicalPct: 251, flatMin: 24, flatMax: 36, attackSpeedPct: 19, runePhysicalPct: 40, quality: 26 }), 704.28, 0.005);
}

function testSpecs(): void {
  const base = { baseType: "Warmonger Bow", rarity: "magic", ilvlMin: 81, stats: [{ id: WEAPON_STATS.physicalPct, min: 155 }] } as const;
  assert.equal(baseSpec(base).query.instantBuyout, true);
  assert.notEqual(specKey(baseSpec(base)), specKey(baseSpec(base, "sell")), "buying and selling the same item are two prices");
  assert.notEqual(specKey(baseSpec(base)), specKey(baseSpec({ ...base, ilvlMin: 80 })));
  const a = { ids: WEAPON_STATS.attackSpeed, min: 15 };
  const b = { ids: WEAPON_STATS.attackLevels, min: 2 };
  const weapon = { category: "weapon.bow", pdpsMin: 450 };
  assert.equal(specKey(finishedWeaponSpec({ ...weapon, sideMods: [a, b] })), specKey(finishedWeaponSpec({ ...weapon, sideMods: [b, a] })), "mod order is not a difference");
  assert.deepEqual(finishedWeaponSpec({ ...weapon, sideMods: [a] }).query.anyOf, [
    { min: 1, filters: [{ id: "explicit.stat_210067635", min: 15 }, { id: "desecrated.stat_210067635", min: 15 }] },
  ]);
  assert.equal(specKey(finishedWeaponSpec(weapon)), specKey(finishedWeaponSpec({ ...weapon, sideMods: [] })));
}

function testAgeLimits(): void {
  const day = 24 * HOUR;
  assert.equal(maxPriceAgeMs("gear", NOW, NOW - 17 * day), 24 * HOUR);
  assert.equal(maxPriceAgeMs("gear", NOW, NOW - 2 * day), 6 * HOUR, "the first week moves fast");
  assert.equal(maxPriceAgeMs("material", NOW, null), 2 * HOUR, "an unknown league start gets the strict limit");
}

async function main(): Promise<void> {
  testPriceFixing();
  testOneSellerManyListings();
  testThinMarket();
  testMixedCurrencies();
  testQuantileAndSample();
  testSteps();
  testBetterItemCapsWorse();
  testSiteDps();
  testSpecs();
  testAgeLimits();
  console.log("  ok — craft pricing: price fixing, one seller, thin market, currencies, steps, site DPS, specs, age limits");
  await runServiceTests();
  await runCaptureTests();
  console.log("ALL PASS — craft pricing");
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
