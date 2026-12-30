/*
 * What the flip numbers claim in words, run by testFlipModel.ts: which gold fees are in an edge, what
 * a "paid" hour is, when the window may be called the last hours, and what a target is.
 */
import assert from "node:assert/strict";
import { config } from "../config/env";
import { cxRankGate } from "../core/cx/cxItemMarkets";
import type { FlipRow } from "../core/flipModel";
import { clock, edgeNote, edgeNotes, feeText, heldText, heldWindow, roundTripTip, TARGET_MEANING, windowText, type HeldWindow } from "../lib/flipWording";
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

export function runFlipWordingCases(suggested: FlipRow): void {
  testFees();
  testPaidHours();
  testTargets(suggested);
  console.log("PASS  flip wording: unknown item fee is said, paid hours carry the configured limit and the data's age, targets are not edges");
}
