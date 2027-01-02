/* The job-based nav of 2026-10-01: Home, grouped strip, Wealth → Stash, Patches in Learn, Alerts and
 * Settings in the header, Beginner "More tools" and out-of-mode banners, and Home's live picks.
 * Pure — no DB, no network. Run: npm run test:learn (runWithTestEnv nav-ia). */
import assert from "node:assert/strict";
import {
  FOLDED_TABS,
  HEADER_TABS,
  NAV_ORDER,
  TAB_GROUP,
  TAB_IDS,
  TAB_REDIRECTS,
  followRenames,
  tabMeta,
  type TabId,
} from "../components/shell/tabRegistry";
import { BEGINNER_TABS, defaultTabFor, isTabVisible, moreTabs, navTabs, parseModeRoute, subTabsFor } from "../lib/navMode";
import { badgeText, hiddenPageName } from "../components/shell/headerText";
import { canonicalSearch } from "../components/shell/canonicalUrl";
import { isRecommendedFlip, topFlips, type TopFlipFields } from "../lib/topFlips";
import { createTtlCache } from "../lib/ttlCache";
import { runHomePickCases } from "./homePickCases";
import { assertPanelExport } from "./tools/toolsTestKit";

const pass = (what: string): void => console.log(`PASS  ${what}`);

/** Every old link the restructure retired, as a browser would ask for it, and where it lands. */
const OLD_LINKS: ReadonlyArray<{ asked: [string, string | null]; lands: [TabId, string | null]; renamed: string[] }> = [
  { asked: ["wealth", null], lands: ["stash", "worth"], renamed: ["tab=wealth"] },
  { asked: ["wealth", "worth"], lands: ["stash", "worth"], renamed: ["tab=wealth"] },
  { asked: ["wealth", "sell"], lands: ["stash", "sell"], renamed: ["tab=wealth"] },
  { asked: ["patches", null], lands: ["learn", "patches"], renamed: ["tab=patches"] },
  { asked: ["patches", "bogus"], lands: ["learn", "patches"], renamed: ["tab=patches", "tool=bogus"] },
  { asked: ["alerts", null], lands: ["alerts", null], renamed: [] },
  { asked: ["settings", null], lands: ["settings", "account"], renamed: [] },
  { asked: ["settings", "account"], lands: ["settings", "account"], renamed: [] },
  { asked: ["settings", "notify"], lands: ["settings", "notify"], renamed: [] },
  { asked: ["settings", "mode"], lands: ["settings", "mode"], renamed: [] },
  { asked: ["settings", "system"], lands: ["settings", "system"], renamed: [] },
  { asked: ["exchange", null], lands: ["flips", null], renamed: ["tab=exchange"] },
  { asked: ["trade", "prices"], lands: ["economy", null], renamed: ["tool=prices"] },
  { asked: ["market", "prices"], lands: ["economy", null], renamed: ["tab=market", "tool=prices"] },
  { asked: ["market", "board"], lands: ["trade", "opportunities"], renamed: ["tab=market", "tool=board"] },
];

function testOldLinks(): void {
  for (const { asked, lands, renamed } of OLD_LINKS) {
    const followed = followRenames(asked[0], asked[1]);
    assert.deepEqual(followed.renamed, renamed, `?tab=${asked[0]}&tool=${asked[1]}: renamed params`);
    const route = parseModeRoute("advanced", followed.tab, followed.tool);
    assert.deepEqual([route.tab, route.tool], lands, `?tab=${asked[0]}&tool=${asked[1]} lands on ${lands.join(" › ")}`);
    assert.deepEqual(route.rejected, [], `?tab=${asked[0]}&tool=${asked[1]} is never rejected`);
  }
  // Alerts and Settings are header pages: every mode reaches them without a banner
  for (const tab of HEADER_TABS) assert.deepEqual(parseModeRoute("beginner", tab, null).hidden, [], `${tab} is in every mode`);
  assert.deepEqual(parseModeRoute("beginner", "settings", "notify"), { tab: "settings", tool: "notify", rejected: [], hidden: [] });
  const stash = followRenames("wealth", "sell");
  assert.deepEqual(parseModeRoute("beginner", stash.tab, stash.tool), { tab: "stash", tool: "sell", rejected: [], hidden: ["tab=stash"] }, "a beginner's old Wealth link opens Stash under the banner");
  const patches = followRenames("patches", null);
  assert.deepEqual(parseModeRoute("beginner", patches.tab, patches.tool), { tab: "learn", tool: "patches", rejected: [], hidden: [] }, "Patch notes is a beginner tool");
  for (const key of ["toString", "constructor", "__proto__", "hasOwnProperty"]) {
    assert.deepEqual(followRenames(key, null), { tab: key, tool: null, renamed: [] }, `?tab=${key} is no redirect (own keys only)`);
    assert.deepEqual(parseModeRoute("advanced", key, null).rejected, [`tab=${key}`]);
  }
  for (const [from, tool] of FOLDED_TABS) {
    const to = TAB_REDIRECTS.get(from);
    assert.ok(to !== undefined, `folded tab ${from} is also a tab redirect`);
    assert.ok(tabMeta(to).tools?.some((t) => t.id === tool), `folded ${from} → ${to} › ${tool} is a registry tool`);
  }
  pass("old links: ?tab=wealth(&tool) → stash, ?tab=patches → learn › patches, alerts/settings(+tools) still route in both modes, prototype keys refused");
}

function testStrip(): void {
  const strip = [...NAV_ORDER, ...HEADER_TABS, "coach"];
  assert.deepEqual([...strip].sort(), [...TAB_IDS].sort(), "strip + header + Coach cover every tab exactly once");
  assert.equal(new Set(strip).size, strip.length);
  assert.deepEqual(NAV_ORDER, ["home", "economy", "farm", "flips", "craft", "trade", "stash", "regex", "learn"]);
  const runs = NAV_ORDER.map((id) => TAB_GROUP[id]).filter((g, i, all) => i === 0 || all[i - 1] !== g);
  assert.deepEqual(runs, ["home", "earn", "items", "tools"], "Home Economy | Farm Flips Craft | Trade Stash | Regex Learn: each group one run");
  assert.deepEqual(BEGINNER_TABS, NAV_ORDER.filter((id) => BEGINNER_TABS.includes(id)), "beginner strip keeps the nav order");
  assert.deepEqual(navTabs("beginner").map((t) => t.id), ["home", "economy", "farm", "trade", "learn", "coach"]);
  assert.deepEqual(moreTabs("beginner").map((t) => t.id), ["flips", "craft", "stash", "regex"], "More tools lists every strip tab a beginner lacks");
  assert.deepEqual(moreTabs("advanced"), []);
  for (const t of moreTabs("beginner")) assert.ok(t.hint.length > 0, `${t.id} has a one-line hint for More tools`);
  assert.equal(defaultTabFor("beginner"), "home");
  assert.equal(defaultTabFor("advanced"), "home");
  assert.equal(subTabsFor("advanced", "home", "member"), null, "Home has no sub-tab bar");
  for (const tab of TAB_IDS) assert.ok(isTabVisible("advanced", tab), `${tab} visible in advanced`);
  assert.equal(tabMeta("stash").label, "Stash");
  assert.deepEqual(tabMeta("learn").tools?.map((t) => t.id), ["what", "currency", "atlas", "patches"]);
  assert.equal(tabMeta("trade").tools?.[0]?.id, "opportunities", "Trade opens on what to buy now");
  assert.equal(tabMeta("economy").tools, undefined, "Economy is one page, no sub-tab to find");
  pass("strip: Home first, four job groups, header pages + Coach apart, beginner = Home/Economy/Farm/Trade/Learn + More tools");
}

function testBannerAndBadge(): void {
  assert.equal(hiddenPageName("flips", null, ["tab=flips"]), "Flips");
  assert.equal(hiddenPageName("trade", "opportunities", ["tool=opportunities"]), "Trade › Opportunities");
  assert.equal(hiddenPageName("craft", "moves", ["tab=craft"]), "Craft", "a hidden tab names the tab, not its tool");
  assert.equal(badgeText(1), "1");
  assert.equal(badgeText(99), "99");
  assert.equal(badgeText(100), "99+");
  assert.equal(badgeText(12_345), "99+", "the bell badge never grows past three characters");
  pass("Advanced banner names the page; bell badge caps at 99+");
}

/** A rewritten old link keeps every param that is not tab/tool (open strategy, filter, shared item). */
function testCanonicalSearch(): void {
  const rewrite = (search: string): string => {
    const params = new URLSearchParams(search);
    const followed = followRenames(params.get("tab"), params.get("tool"));
    const route = parseModeRoute("advanced", followed.tab, followed.tool);
    return canonicalSearch(search, route);
  };
  assert.equal(rewrite("?tab=wealth&tool=sell&item=abc"), "?tab=stash&tool=sell&item=abc");
  assert.equal(rewrite("?tab=farm&tool=board&strategy=x&budget=mid"), "?tab=farm&tool=strategies&strategy=x&budget=mid");
  assert.equal(rewrite("?tab=patches&s=old"), "?tab=learn&tool=patches&s=old");
  assert.equal(rewrite("?tab=trade&tool=prices&cat=runes&q=Ancient"), "?tab=economy&cat=runes&q=Ancient", "a shared price link keeps its category and search");
  assert.equal(rewrite("?strategy=x&tab=market&tool=board"), "?tab=trade&tool=opportunities&strategy=x", "tab/tool lead, the rest keep their order");
  assert.equal(rewrite("?tab=bogus&q=a%20b"), "?tab=home&q=a+b", "an unknown tab lands on Home, extra params still kept");
  assert.equal(canonicalSearch("", { tab: "flips", tool: null }), "?tab=flips");
  pass("rename rewrite keeps extra params (item, strategy, budget, s, q)");
}

function testSharedRules(): void {
  const row = (over: Partial<TopFlipFields>): TopFlipFields => ({ source: "cx", ranked: true, risk: null, worthScore: 50, ...over });
  assert.ok(isRecommendedFlip(row({})));
  assert.ok(!isRecommendedFlip(row({ source: "estimated" })), "an estimate is never a top card, on Flips or Home");
  assert.ok(!isRecommendedFlip(row({ ranked: false })));
  assert.ok(!isRecommendedFlip(row({ risk: "DECLINE" })));
  const top = topFlips([row({ worthScore: 10 }), row({ worthScore: 90, source: "estimated" }), row({ worthScore: 70 })], 3);
  assert.deepEqual(top.map((r) => r.worthScore), [70, 10]);
  const cache = createTtlCache<number>(1000);
  let computed = 0;
  const compute = (): number => ++computed;
  assert.equal(cache.get("a", compute, 0), 1);
  assert.equal(cache.get("a", compute, 999), 1, "served from cache inside the TTL");
  assert.equal(cache.get("a", compute, 1000), 2, "recomputed at the TTL");
  assert.equal(cache.get("b", compute, 1000), 3, "keys are separate");
  assert.throws(() => cache.get("c", () => { throw new Error("boom"); }, 1000), /boom/);
  assert.equal(cache.get("c", compute, 1001), 4, "a throwing compute caches nothing");
  pass("one top-flip rule (cx, ranked, not falling) for Flips + Home; TTL cache expires, separates keys, never caches a throw");
}

function testWiring(): void {
  assertPanelExport("src/components/patches/PatchesBoard.tsx", "PatchesBoard", "src/components/shell/tabs/LearnTab.tsx");
  assertPanelExport("src/components/shell/tabs/HomeTab.tsx", "HomeTab", "src/components/shell/AppShell.tsx");
  assertPanelExport("src/components/shell/tabs/StashTab.tsx", "StashTab", "src/components/shell/AppShell.tsx");
  assertPanelExport("src/components/shell/AdvancedBanner.tsx", "AdvancedBanner", "src/components/shell/AppShell.tsx");
  assertPanelExport("src/components/shell/MoreTools.tsx", "MoreTools", "src/components/shell/TabNav.tsx");
  pass("wiring: Patch notes in Learn, Home + Stash + Advanced banner in the shell, More tools in the strip");
}

testOldLinks();
testStrip();
testBannerAndBadge();
testCanonicalSearch();
testSharedRules();
testWiring();
runHomePickCases();
