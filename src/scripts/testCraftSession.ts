/* What one account must not see of another in the same browser tab: the module-level net-worth store
 * is dropped on logout and login, and the craft budget is stored per user. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { netWorthSnapshot, resetNetWorthSummary, subscribeNetWorth } from "../components/wealth/useNetWorthSummary";
import { budgetStorageKey } from "../lib/craftBudget";

/** Each call to fetch waits here until the test answers it. */
const pending: Array<(netWorthDiv: number) => void> = [];
globalThis.fetch = () =>
  new Promise<Response>((resolve) => {
    pending.push((netWorthDiv) => resolve(new Response(JSON.stringify({ netWorthDiv, change24hPct: null }))));
  });
Object.assign(globalThis, { window: { setInterval: () => 1, clearInterval: () => undefined } });
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

async function testNetWorthStore(): Promise<void> {
  const leaveA = subscribeNetWorth(() => undefined);
  pending.shift()!(250);
  await settle();
  assert.equal(netWorthSnapshot().data?.netWorthDiv, 250);
  leaveA();
  assert.equal(netWorthSnapshot().data?.netWorthDiv, 250, "unmounting alone keeps it: that was the leak");

  const leaveAgain = subscribeNetWorth(() => undefined); // user A's read is now in flight
  const lateForA = pending.shift()!;
  leaveAgain();
  resetNetWorthSummary();
  assert.deepEqual(netWorthSnapshot(), { data: null, error: null, loaded: false });

  const leaveB = subscribeNetWorth(() => undefined);
  lateForA(250);
  await settle();
  assert.equal(netWorthSnapshot().data, null, "an answer meant for the previous account is dropped");
  pending.shift()!(3);
  await settle();
  assert.equal(netWorthSnapshot().data?.netWorthDiv, 3);
  leaveB();
}

function testPerUserBudget(): void {
  assert.notEqual(budgetStorageKey(1), budgetStorageKey(2));
  // the three ways into and out of an account
  for (const file of ["src/app/login/page.tsx", "src/components/TopBar.tsx", "src/components/LogoutEverywhere.tsx"]) {
    assert.ok(readFileSync(file, "utf8").includes("resetNetWorthSummary();"), `${file} must drop the net worth`);
  }
}

// tsx emits CJS here (no top-level await); a failure is rethrown loudly
testNetWorthStore()
  .then(() => {
    testPerUserBudget();
    console.log("ALL PASS — craft session: net worth dropped on logout/login, late reads ignored, budget stored per user");
  })
  .catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
