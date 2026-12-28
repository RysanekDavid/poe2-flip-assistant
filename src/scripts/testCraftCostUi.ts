/* Markup of the cost-sectioned recipe list, from the committed recipes and made-up prices: tier
 * headings, "at least", "needs X more", the affordability filter and the expanded chip. */
import assert from "node:assert/strict";
import { createElement } from "react";
import { markup, textOf } from "./markupKit";
import type { RecipeView } from "../components/craft/craftView";
import type { CraftBudget } from "../components/craft/cost/useCraftBudget";
import { priceMaterials } from "../core/craftLegPricing";
import { provenanceViews } from "../core/craftProvenance/view";
import { RECIPES, recipePurpose, type LegReport } from "../core/craftRecipes";
import { resolveBudget } from "../lib/craftBudget";

const { RecipeList } = require("../components/craft/RecipeList") as typeof import("../components/craft/RecipeList");
const { CostSummary } = require("../components/craft/cost/CostViews") as typeof import("../components/craft/cost/CostViews");
const { AffordableFilter, BudgetControl } = require("../components/craft/cost/BudgetControl") as typeof import("../components/craft/cost/BudgetControl");
const { recipeCost } = require("../components/craft/cost/recipeCost") as typeof import("../components/craft/cost/recipeCost");
/* rows read the shared margins feed for their preview; the provider's fetch lives in an effect, which a
 * server render never runs */
const { CraftMarginsProvider } = require("../components/craft/CraftMarginsContext") as typeof import("../components/craft/CraftMarginsContext");
const { CraftQuotesProvider } = require("../components/craft/CraftQuotesContext") as typeof import("../components/craft/CraftQuotesContext");
const { Wrench } = require("lucide-react") as typeof import("lucide-react");
/* the panel's own domain table would pull the whole app shell (next/font) into a plain tsx run */
const meta = { title: "Domain", icon: Wrench };
const domains = { jewel: meta, weapon: meta, jewellery: meta, armour: meta };

const { views } = provenanceViews(RECIPES, new Map());
const sellable = RECIPES.filter((r) => recipePurpose(r) === "sell");
assert.ok(sellable.length >= 4, "four sell recipes to price");
const [first, second, third, fourth] = sellable as [(typeof RECIPES)[number], (typeof RECIPES)[number], (typeof RECIPES)[number], (typeof RECIPES)[number]];

const leg = (priceDiv: number): LegReport => ({
  priceDiv, samples: 10, total: 30, searchUrl: "https://example.invalid", outliersDropped: 0, unresolvedStats: [], icon: null,
  floorDiv: 0.05, percentile: 0.2, sampled: 20, method: "floor-percentile", band: null, relaxed: false, unrated: 0,
});

/** One recipe row with every material at 0.01 div and a base at `base` div (null = unscanned). */
function view(recipe: (typeof RECIPES)[number], base: number | null, priced = true): RecipeView {
  const prices = new Map(priced ? recipe.materials.map((m) => [m.material.id, { itemId: m.material.id, itemName: m.material.label, priceDiv: 0.01, icon: null, change7d: null, spark7d: null, ageMin: 1 }]) : []);
  const materials = priceMaterials(recipe, prices).lines;
  const report: RecipeView["report"] =
    base == null
      ? null
      : {
          key: recipe.key, status: "ok", base: leg(base), result: leg(base * 3), materials, materialsDiv: 0.1, hitRate: recipe.hitRate,
          hitRateBasis: "unknown", hitRateN: 0, evDiv: 1, marginPct: 10, error: null, valuation: "comparable-result", returnFlagged: false, nearMiss: null,
        };
  const provenance = views.get(recipe.key);
  assert.ok(provenance);
  return {
    key: recipe.key, label: recipe.label, domain: recipe.domain, purpose: "sell", hotFor: ["Titan", "Knight", "Shaman"], heroIcon: null, guide: recipe.guide, preview: null,
    provenance, baseSpec: recipe.base, resultSpec: recipe.result, materialSpecs: [], report, gate: { ok: false, reasons: ["x"] },
    scannedAt: null, scanStale: false, lastError: null, lastErrorAt: null, evHistory: [], liveMaterials: materials,
  };
}

const budgetOf = (amount: number | null, unit: "div" | "chaos" = "div", onlyAffordable = false): CraftBudget => ({
  ...resolveBudget({ unit, amount }, null, 40), chaosPerDivine: 40, onlyAffordable,
  setAmount: () => undefined, setUnit: () => undefined, setOnlyAffordable: () => undefined, resetToNetWorth: null,
});

const recipes = [view(first, 50), view(second, 0.2), view(third, null), view(fourth, null, false)];
const list = (budget: CraftBudget, open: string[] = [], pickedClass: string | null = null): string =>
  markup(
    createElement(CraftMarginsProvider, {
      children: createElement(CraftQuotesProvider, {
        userId: 1,
        budget,
        children: createElement(RecipeList, {
          recipes, budget, ex: 200, icons: {}, intervalMin: 5, domains, pickedClass, open: new Set(open),
          onToggle: () => undefined, onOpen: () => undefined,
        }),
      }),
    }),
  );

function testWholeOrbs(): void {
  const line = { key: "x", label: "Perfect Orb", qty: 0.35, unitDiv: 100, totalDiv: 35 };
  const r = recipes[0]!;
  const c = recipeCost({ ...r, liveMaterials: [{ ...r.liveMaterials[0]!, ...line }] });
  assert.equal(c.knownDiv, 150, "one try needs the whole orb on top of the 50 div base");
  assert.ok(Math.abs(c.perSuccessDiv! - 85 / c.hitRate) < 1e-9, "the average counts 0.35 of it");
}

function testOwnBase(): void {
  const unscanned = recipes[2]!;
  assert.equal(recipeCost(unscanned).tier, "incomplete");
  assert.equal(recipeCost(unscanned, 12).tier, "investment", "a typed base price completes the cost");
  const scanned = recipes[0]!;
  assert.equal(recipeCost(scanned, 1).knownDiv, recipeCost(scanned).knownDiv, "a scanned base wins over a typed one");
}

function testUnconvertedNote(): void {
  const budget = { ...budgetOf(80), ...resolveBudget({ unit: "div", amount: 80, unconverted: true }, null, null) };
  assert.match(textOf(markup(createElement(BudgetControl, { budget }))), /not converted \(no Chaos rate\): it now means 80 Divine/);
}

function testSections(): void {
  const html = list(budgetOf(10));
  const text = textOf(html);
  const at = (s: string): number => {
    const i = text.indexOf(s);
    assert.ok(i >= 0, `missing "${s}" in: ${text.slice(0, 600)}`);
    return i;
  };
  const order = [at("Starter under 1 div"), at(second.label), at("Endgame 40 div and up"), at(first.label), at("Price incomplete a part has no price"), at(third.label), at(fourth.label)];
  assert.deepEqual(order, [...order].sort((a, b) => a - b), "cheapest tier first, incomplete prices last");
  assert.doesNotMatch(text, /Budget 1 to under|Investment/, "the unscanned recipe claims no level of its own");
  assert.match(text, /1 try at least /, "an unscanned recipe shows a lower bound");
  assert.match(text, /needs 4[01](\.\d+)? div more/, "above the budget says how much is missing");
  assert.ok(html.includes("opacity-50"), "the row above the budget is dimmed");
  assert.ok(html.includes("border-l-pink-400") && html.includes("border-l-stone-400") && html.includes("border-l-neutral-600"), "tier accents on the rows");
  assert.match(textOf(list(budgetOf(400, "chaos"))), /needs [\d,.]+ chaos more/);
  assert.doesNotMatch(textOf(list(budgetOf(null))), /needs|hidden/, "no budget, no judgement");
}

function testHotBadge(): void {
  assert.match(textOf(list(budgetOf(null))), /hot · Titan, Knight \+1/, "the hottest classes are named, the rest counted");
  assert.match(textOf(list(budgetOf(null), [], "Shaman")), /hot · Shaman, Titan \+1/, "the picked class comes first");
  assert.doesNotMatch(textOf(list(budgetOf(null))), /worn by|% of/, "no share of players is printed");
}

function testAffordableOnly(): void {
  const text = textOf(list(budgetOf(10, "div", true)));
  assert.ok(text.includes(second.label) && !text.includes(first.label) && !text.includes(fourth.label));
  assert.match(text, /hidden: 1 above your budget, 2 not fully priced/);
  assert.ok(textOf(list(budgetOf(10, "div", true), [first.key])).includes(first.label), "an open card stays");
}

function testExpandedAndControl(): void {
  const r = recipes[0]!;
  const summary = createElement(CostSummary, { cost: recipeCost(r), fit: { kind: "over" as const, needDiv: 40, atLeast: false }, budget: budgetOf(10), ex: 200 });
  const html = markup(summary);
  assert.match(textOf(html), /Endgame one try 50(\.\d+)? div average per success \d+(\.\d+)? div needs 40 div more/);
  const unpriced = createElement(CostSummary, { cost: recipeCost(recipes[3]!), fit: { kind: "unknown" as const }, budget: budgetOf(10), ex: 200 });
  assert.match(textOf(markup(unpriced)), /Price incomplete one try not priced average per success not priced$/, "nothing to add to \"not priced\"");
  const expanded = list(budgetOf(10), [first.key]);
  assert.match(textOf(expanded), /Endgame one try 50(\.\d+)? div average per success \d+(\.\d+)? div needs 41 div more/, "the open row shows the chip and both figures");
  assert.match(expanded, /class="inline-flex items-center gap-1 rounded border px-1\.5 text-xs border-pink-400\/50 text-pink-300"/, "the tier chip itself");
  // every material is 0.01 div today, the report claims +1 div: the row and the formula both redo the sum
  const ev = first.hitRate * 150 - 50 - r.liveMaterials.reduce((sum, l) => sum + (l.totalDiv ?? 0), 0);
  const shown = `${ev < 0 ? "−" : "+"}${Math.abs(ev).toLocaleString("en", { maximumFractionDigits: 2 })} div`;
  assert.ok(Math.abs(ev) >= 1 && textOf(expanded).split(shown).length - 1 >= 3, `row, facts and formula show the same ${shown}`);
  const control = markup(createElement(BudgetControl, { budget: budgetOf(80, "chaos") }));
  assert.ok(control.includes('value="80"') && control.includes('aria-label="Chaos Orb"') && control.includes('aria-pressed="true"'));
  assert.match(textOf(control), /^Budget/);
  const tick = (amount: number | null): string => markup(createElement(AffordableFilter, { budget: budgetOf(amount) }));
  assert.match(textOf(tick(80)), /only what I can afford/);
  assert.ok(tick(null).includes("disabled") && !tick(80).includes("disabled"), "nothing to compare with until a budget is set");
}

testWholeOrbs();
testOwnBase();
testUnconvertedNote();
testSections();
testHotBadge();
testAffordableOnly();
testExpandedAndControl();
console.log("ALL PASS — craft cost UI: tier sections cheapest first, lower bounds, needs-more, dimming, affordability filter, expanded chip, budget control");
