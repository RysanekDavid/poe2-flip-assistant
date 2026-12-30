import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TradeHttpError } from "../../api/tradeErrors";
import { createCraftPricing } from "../../core/craft/pricing/service";
import { finishedWeaponSpec } from "../../core/craft/pricing/specs";
import { follow, followRecords, watchList } from "./follow";
import { fakeTrade, LEAGUE, NOW, RATES, sellers } from "./pricingFixtures";
import { isGone, openRawStore, type RawStore } from "./rawStore";

const filesIn = (dir: string): string => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name), "utf8")).join("\n");

async function captureOne(store: RawStore): Promise<void> {
  const trade = fakeTrade([...sellers(4, 5, 6), { seller: "seller-0", amount: 7 }]);
  const pricing = createCraftPricing({
    league: LEAGUE, leagueStartMs: null, trade, rates: () => RATES, now: () => NOW,
    onSearch: (seen) => store.saveCapture("rare-470", LEAGUE, seen),
  });
  await pricing.price(finishedWeaponSpec({ category: "weapon.bow", pdpsMin: 470 }));
}

function testNothingPersonalIsSaved(store: RawStore): void {
  const saved = filesIn(store.dir);
  for (const secret of ["seller-0", "SecretCharacter", "Secret Tab", "secret-token", "@seller"]) {
    assert.equal(saved.includes(secret), false, `"${secret}" must not reach the disk`);
  }
  const [capture] = store.captures();
  assert.ok(capture != null);
  const keys = capture.listings.map((l) => l.sellerKey);
  assert.deepEqual([keys.length, new Set(keys).size, keys[0] === keys[3]], [4, 3, true], "the hash still tells one seller from another");
  assert.equal(capture.listings[0]?.item?.ilvl, 82);
}

/** "Cannot ask" must never read as "gone", and an empty slot or `gone` flag both mean gone. */
function testFollowStates(store: RawStore): void {
  const watched = [...watchList(store.captures()).values()].flat();
  assert.equal(watched.length, 4);
  const entry = (i: number, amount: number, extra = {}): unknown => ({
    id: watched[i]?.listing.id, ...extra, listing: { price: { amount, currency: "divine" }, account: { name: "x" } },
  });
  const states = followRecords(watched, [entry(0, 4), entry(1, 3), null, entry(3, 7, { gone: true })], store.salt, NOW + 6 * 3_600_000);
  assert.deepEqual(states.map((s) => s.state), ["listed", "repriced", "gone", "gone"]);
  assert.deepEqual([states[1]?.after?.amount, states[0]?.ageHours], [3, 6]);
  assert.ok(followRecords(watched, null, store.salt, NOW).every((s) => s.state === "unchecked"));
  assert.equal(isGone({ id: "a", item: { gone: true } }), true);
}

async function testFollowRun(store: RawStore): Promise<void> {
  const expired = { ...fakeTrade([]), fetchRaw: () => Promise.reject(new TradeHttpError("query expired", 404)) };
  await follow(store, expired);
  const report = readdirSync(store.dir).find((f) => f.startsWith("follow-"));
  assert.ok(report != null);
  const text = readFileSync(join(store.dir, report), "utf8");
  assert.match(text, /NOT proof of a sale/);
  assert.equal((text.match(/"unchecked"/g) ?? []).length, 4);
}

export async function runCaptureTests(): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "bow-prices-test-"));
  try {
    const store = openRawStore(dir);
    await captureOne(store);
    testNothingPersonalIsSaved(store);
    testFollowStates(store);
    await testFollowRun(store);
    store.chargeSearch("a");
    assert.equal(openRawStore(dir).searchesUsed(), 1, "the search count survives a restart");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log("  ok — raw captures: nothing personal saved, follow-up states, expired searches");
}
