/* The recipe list as guides (temp DB via runWithTestEnv): what the server sends, the order of the
 * list, what a card renders and what logging an attempt posts. No sale price, margin or hit rate
 * may come out of any of them. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import "../config/env";
import { craftGuides } from "../core/craftGuides";
import { recipePreviews } from "../core/craftPreview/recipePreviews";
import { LISTED_RECIPES, RECIPES, WITHDRAWN_RECIPE_KEYS } from "../core/craftRecipes";
import { addCraftAttempt, listCraftAttempts } from "../db/craftQueries";
import { insertSnapshots } from "../db/marketQueries";
import { recipeSections } from "../components/craft/recipeOrder";
import type { RecipeView } from "../components/craft/craftView";

const { RecipeGuideRow } = require("../components/craft/RecipeGuideRow") as typeof import("../components/craft/RecipeGuideRow");
const { RecipeGuidesProvider } = require("../components/craft/RecipeGuidesContext") as typeof import("../components/craft/RecipeGuidesContext");
const { WithdrawnSessionNotice } = require("../components/craft/WithdrawnSessionNotice") as typeof import("../components/craft/WithdrawnSessionNotice");
const { HotBadge } = require("../components/craft/HotBadge") as typeof import("../components/craft/HotBadge");
const { saveAttempt } = require("../components/craft/LogAttempt") as typeof import("../components/craft/LogAttempt");

const LEAGUE = "Guide Test League";
/** A sale price, a cost of a whole craft, a margin or a hit rate, as the guides used to word them. */
const MONEY_CLAIM = /\bEV\b|profit|\bmargin|\d\+?\s?(div|divines?|ex|exalts?|chaos(?! res))\b|\b(a few|a couple( of)?|a handful of|several|some)\s+(div|divines?|ex|exalts?)\b|hit ?rate|hitRate|priced in|break.?even|one hit pays|\bpays (for itself|back|several)|\bsale price\b|what you paid for|below cost|costs? more than it returns|cheaper than|comes back/i;
const ECONOMIC_KEY = /^(ev|evDiv|marginPct|margin|hitRate|qty|report|rank|gate|nearMiss|evHistory|marketCheck|creatorClaims|totalDiv)$/i;

function keysOf(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keysOf(v, found));
  else if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      found.add(key);
      keysOf(child, found);
    }
  }
  return found;
}

insertSnapshots(LEAGUE, [
  { itemId: "exalted", itemName: "Exalted Orb", category: "Currency", baseValue: 0.004, volume: 10, change7d: 0, spark7d: [], icon: null },
]);
const data = craftGuides(LEAGUE);
const previews = recipePreviews();
const views: RecipeView[] = data.recipes.map((r) => ({ ...r, preview: previews[r.key] ?? null }));

function testListing(): void {
  const listed = data.recipes.map((r) => r.key);
  assert.equal(listed.length, RECIPES.length - WITHDRAWN_RECIPE_KEYS.size);
  for (const key of ["boots_es_ms_spirit_fracture", "amulet_plus4_breach_quality"]) {
    assert.ok(!listed.includes(key), `${key} is withdrawn`);
    assert.ok(RECIPES.some((r) => r.key === key), `${key} keeps its name for logged attempts`);
  }
  const leaked = [...keysOf(data.recipes)].filter((k) => ECONOMIC_KEY.test(k));
  assert.deepEqual(leaked, [], "no modelled field leaves the server");
  const materials = data.recipes.flatMap((r) => r.materials);
  assert.ok(materials.some((m) => m.id === "exalted" && m.unitDiv === 0.004), "today's unit price");
  assert.ok(materials.some((m) => m.unitDiv === null), "an unpriced material says so");
}

function testWithdrawnSession(): void {
  assert.deepEqual(data.withdrawn.map((r) => r.key).sort(), [...WITHDRAWN_RECIPE_KEYS].sort(), "a saved session on one can be named");
  const notice = (logged: boolean): string =>
    textOf(markup(createElement(WithdrawnSessionNotice, { label: "Old boots", logged, onDismiss: () => undefined })));
  assert.match(notice(true), /Old boots.*has been withdrawn.*close it in the craft log below/);
  assert.match(notice(false), /has been withdrawn.*No attempt was logged/);
}

function testHotBadge(): void {
  const badge = (picked: string | null, hotFor = ["Titan", "Knight", "Shaman"]): string => textOf(markup(createElement(HotBadge, { hotFor, picked })));
  assert.match(badge(null), /hot · Titan, Knight \+1/, "the hottest classes are named, the rest counted");
  assert.match(badge("Shaman"), /hot · Shaman, Titan \+1/, "the picked class comes first");
  assert.doesNotMatch(badge(null), /worn by|% of/, "no share of players is printed");
  assert.equal(badge(null, []), "", "no badge without a class");
}

function testOrder(): void {
  const row = (label: string, domain: RecipeView["domain"], hotFor: string[] = []) => ({ label, domain, hotFor });
  const sections = recipeSections([row("z jewel", "jewel"), row("b bow", "weapon"), row("hot ring", "jewellery", ["Titan"]), row("a bow", "weapon"), row("hot bow", "weapon", ["Titan"])]);
  assert.deepEqual(sections.map((s) => [s.id, s.recipes.map((r) => r.label)]), [
    ["hot", ["hot bow", "hot ring"]],
    ["weapon", ["a bow", "b bow"]],
    ["jewel", ["z jewel"]],
  ]);
}

function testClaimPattern(): void {
  for (const claim of ["a base worth 40+ div bare", "cost a few ex", "~100+ div", "70 divines", "~8 chaos"]) assert.match(claim, MONEY_CLAIM, claim);
  for (const fine of ["+20% to Chaos Resistance", "a few Exalted Orbs", "modifier level 50"]) assert.doesNotMatch(fine, MONEY_CLAIM, fine);
}

function testNoMoneyClaims(): void {
  const claims: string[] = [];
  const walk = (value: unknown, at: string): void => {
    if (typeof value === "string") {
      if (MONEY_CLAIM.test(value)) claims.push(`${at}: ${value}`);
    } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${at}[${i}]`));
    else if (value !== null && typeof value === "object") {
      // step materials and retry targets are names, not prose
      for (const [k, v] of Object.entries(value)) if (k !== "mats" && k !== "retryFrom") walk(v, `${at}.${k}`);
    }
  };
  for (const r of data.recipes) walk({ label: r.label, guide: r.guide, durability: r.provenance.durability }, r.key);
  for (const r of LISTED_RECIPES) walk(previews[r.key], `preview ${r.key}`);
  assert.deepEqual(claims, [], "no hand-written sale price, craft cost or hit rate in a listed guide");
}

function testCard(): void {
  for (const r of views) {
    const html = markup(
      createElement(RecipeGuidesProvider, {
        children: createElement(RecipeGuideRow, { r, ex: 250, icons: {}, pickedClass: null, open: true, onToggle: () => undefined }),
      }),
    );
    const text = textOf(html);
    assert.ok(text.includes("shopping list") && text.includes("price of one") && text.includes("Sources"), `${r.key}: a guide card`);
    // third-party video and article titles are cited as they are ("… Crafting For Profit")
    assert.doesNotMatch(text.slice(0, text.lastIndexOf("Sources")), /\bEV\b|profit|\bmargin|hit rate|break.?even|Creator said|market check/i, r.key);
  }
}

async function testAttempt(): Promise<void> {
  const sent: Array<{ method: string; body: unknown }> = [];
  globalThis.fetch = async (_url, init) => {
    sent.push({ method: String(init?.method), body: JSON.parse(String(init?.body)) as unknown });
    return new Response(JSON.stringify({ id: 7 }));
  };
  Object.assign(globalThis, { window: { dispatchEvent: () => true } });
  await saveAttempt({ attemptId: null, recipeKey: "bow_amanamu", base: "2,5", mats: "1", sold: "9", result: "hit" });
  assert.deepEqual(sent, [{ method: "POST", body: { recipeKey: "bow_amanamu", baseCostDiv: 2.5, matsCostDiv: 1, outcome: "hit", soldDiv: 9 } }], "cost and result in one write");
  sent.length = 0;
  await assert.rejects(saveAttempt({ attemptId: null, recipeKey: "bow_amanamu", base: "1", mats: "1", sold: "9", result: "open" }), /no sale yet/);
  await assert.rejects(saveAttempt({ attemptId: null, recipeKey: "bow_amanamu", base: "", mats: "1", sold: "", result: "open" }), /enter what you paid/);
  await assert.rejects(saveAttempt({ attemptId: 3, recipeKey: "bow_amanamu", base: "", mats: "", sold: "lots", result: "brick" }), /not an amount/);
  assert.equal(sent.length, 0, "nothing is written for an incomplete entry");
  await saveAttempt({ attemptId: 3, recipeKey: "bow_amanamu", base: "", mats: "", sold: "", result: "brick" });
  assert.deepEqual(sent, [{ method: "PATCH", body: { id: 3, outcome: "brick", soldDiv: null } }]);
}

/** One row per attempt, closed or open, written by the single insert the POST makes. */
function testStoredAttempt(): void {
  const base = { recipeKey: "bow_amanamu", baseCostDiv: 2, matsCostDiv: 1 };
  const before = listCraftAttempts(1, 10_000).length; // the temp database outlives a run
  const closed = addCraftAttempt(1, { ...base, outcome: "hit", soldDiv: 9 });
  const open = addCraftAttempt(1, base);
  const rows = new Map(listCraftAttempts(1, 10_000).map((a) => [a.id, a]));
  assert.equal(rows.size - before, 2);
  assert.deepEqual([rows.get(closed)?.outcome, rows.get(closed)?.sold_div, rows.get(closed)?.closed_at !== null], ["hit", 9, true]);
  assert.deepEqual([rows.get(open)?.outcome, rows.get(open)?.sold_div, rows.get(open)?.closed_at], ["open", null, null]);
}

testListing();
testWithdrawnSession();
testHotBadge();
testOrder();
testClaimPattern();
testNoMoneyClaims();
testCard();
testStoredAttempt();
testAttempt()
  .then(() => console.log("ALL PASS — craft guide list: no modelled money, withdrawn recipes, hot-then-type order, attempts at the player's numbers"))
  .catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
