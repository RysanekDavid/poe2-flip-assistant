/*
 * What the flip numbers claim in words, run by testFlipModel.ts: which gold fees are in an edge, what
 * a "paid" hour is, when the window may be called the last hours, and what a target is.
 */
import assert from "node:assert/strict";
import { config } from "../config/env";
import { cxRankGate } from "../core/cx/cxItemMarkets";
import { scoreItem, type FlipRow } from "../core/flipModel";
import { formatPriceDenom } from "../core/treasury";
import { clock, edgeNote, edgeNotes, feeText, heldText, heldWindow, ratioListNote, ratioNote, roundTripTip, TARGET_MEANING, windowText, type HeldWindow } from "../lib/flipWording";
import { near } from "./cxTestFixtures";

const NEWEST = 1_789_570_800;
const NOW = NEWEST * 1000 + 40 * 60_000;
const HOUR_MS = 60 * 60_000;
const W: HeldWindow = { minEdgePct: 5, windowHours: 6, newestHour: NEWEST };

function testFees(): void {
  assert.equal(feeText(true), "after gold fees");
  assert.equal(feeText(false), "item's own gold fee not counted", "an unknown fee is said, never hidden behind 'after gold fees'");
  assert.match(roundTripTip(W, NOW, false), /The item's own gold fee is not counted/);
  assert.doesNotMatch(roundTripTip(W, NOW, true), /not counted/);
}

function testPaidHours(): void {
  assert.equal(heldText(4, W, NOW), "paid 5% or more in 4 of the last 6 hours");
  assert.equal(heldText(4, { ...W, minEdgePct: 7.5 }, NOW), "paid 7.5% or more in 4 of the last 6 hours", "the configured limit, not a fixed 5");
  assert.equal(heldText(null, W, NOW), null, "unknown is left out, never 0 of 6");
  assert.equal(heldText(4, null, NOW), null, "no limit known → no claim");
  assert.equal(windowText(W, NEWEST * 1000 + 2 * HOUR_MS), "last 6 hours");
  const old = NEWEST * 1000 + 2 * HOUR_MS + 1;
  assert.equal(windowText(W, old), `6 hours to ${clock(NEWEST)}`, "older data names its end instead of saying last");
  assert.equal(heldText(5, W, old), `paid 5% or more in 5 of the 6 hours to ${clock(NEWEST)}`);
  const gate = cxRankGate();
  assert.equal(gate.minEdgePct, config.cx.edgeThresholdPct, "the server sends the limit it counts with");
  assert.deepEqual(heldWindow({ newestHour: NEWEST, rankGate: gate }), { ...W, minEdgePct: config.cx.edgeThresholdPct });
  assert.equal(heldWindow(null), null);
}

/** `suggested` = a scored row without an exchange market. */
function testTargets(suggested: FlipRow): void {
  assert.ok(near(suggested.edgePct, (suggested.marketSellDisp.amount / suggested.marketBuyDisp.amount - 1) * 100), "the % is exactly sell ÷ buy of the two suggested prices");
  assert.equal(suggested.feeDiv, null, "…with no fee taken off, as the sentence says");
  assert.equal(edgeNote(suggested), `target = ${TARGET_MEANING}`);
  assert.equal(edgeNote({ source: "cx", feeComplete: false }), "Edge: item's own gold fee not counted");
  assert.equal(edgeNote({ source: "cx", feeComplete: true }), null);
  const cx = { source: "cx", feeComplete: false } as const;
  assert.equal(edgeNotes([cx, suggested, cx, suggested]).length, 2, "each note once per list");
  assert.deepEqual(edgeNotes([]), []);
}

const EX_PER_DIV = 400;
const RATES = { exaltPerDivine: EX_PER_DIV, chaosPerDivine: 10 };
/** One volume per recommendOffsets band: ±3, 5, 7 and 10%. */
const VOLUMES = [100, 500, 2_000, 9_000] as const;

function targetWorth(ex: number, volume: number): FlipRow {
  return scoreItem({ itemId: "t", itemName: "T", category: "Runes", baseValue: ex / EX_PER_DIV, volume, change7d: null, spark7d: null, icon: null }, RATES);
}

/** "19,723 Ex" → 19723: what a player reads, not the number behind it. */
const read = (text: string): number => Number(text.split(" ")[0]?.replaceAll(",", ""));

/** The % a player gets from the two prices on screen is the % on screen. */
function testShownPricesGiveTheShownPct(): void {
  const worths = [0.4, 1, 3, 8, 50, 5_000];
  // …and a sweep, so no value between them falls on a coarse rounding step
  for (let ex = 0.02; ex < 60_000; ex *= 1.013) worths.push(ex);
  for (const ex of worths) {
    for (const volume of VOLUMES) {
      const r = targetWorth(ex, volume);
      const [buy, sell] = [formatPriceDenom(r.buyDisp), formatPriceDenom(r.sellDisp)];
      const shown = Number(r.edgePct.toFixed(1));
      const fromPrices = (read(sell) / read(buy) - 1) * 100;
      assert.equal(buy.split(" ")[1], sell.split(" ")[1], "one currency for both prices");
      assert.ok(Math.abs(fromPrices - shown) <= 1, `${ex} Ex: ${buy} → ${sell} gives ${fromPrices.toFixed(2)}%, shown ${shown}%`);
    }
  }
  assert.deepEqual([8, 1, 0.4].map((ex) => formatPriceDenom(targetWorth(ex, 100).buyDisp)), ["7.76 Ex", "0.97 Ex", "0.388 Ex"]);
}

/** The exchange fills only at N:1 (cxMarketModel), so an exact price per item may not be an order anyone can place. */
function testWholeRatios(): void {
  const eight = targetWorth(8, 100);
  assert.equal(ratioNote(eight), "The exchange only trades at whole ratios. Both prices are nearest to the same one, 1 item for 8 Ex, so this target cannot be placed as shown.");
  assert.match(ratioNote(targetWorth(0.4, 9_000)) ?? "", /buy 3 items for 1 Ex and sell 2 items for 1 Ex: \+50\.0% instead of \+22\.2%/);
  assert.equal(ratioNote(targetWorth(199, 9_000)), null, "a fine grid keeps the target, so nothing is said");
  assert.equal(ratioNote({ ...eight, source: "cx" }), null, "an observed edge has its own grid guard");
  assert.match(ratioListNote([targetWorth(199, 9_000), eight]) ?? "", /cannot be placed as shown/);
  assert.equal(ratioListNote([targetWorth(199, 9_000)]), null);
}

export function runFlipWordingCases(suggested: FlipRow): void {
  testFees();
  testPaidHours();
  testTargets(suggested);
  testShownPricesGiveTheShownPct();
  testWholeRatios();
  console.log("PASS  flip wording: unknown item fee is said, paid hours carry the configured limit and the data's age, targets are not edges, shown prices give the shown %, whole ratios are named");
}
