/* Craft budget pick: attempts, chance of a hit and stop-at-first-hit profit, the lists every recipe
 * lands in, and how a scan and the player's own price combine into one quote. Pure — no DB, no network. */
import { budgetOutcome, evOf, moneyToDiv, rankByBudget, type BudgetInput, type TryQuote } from "../core/craftBudgetPick";
import { materialsHeld, repriceReport } from "../core/craftReprice";
import { rankGate } from "../core/craftValuation";
import { isCraftable, OWN_PRICE_MAX_AGE_MS, quoteRecipe } from "../components/craft/craftQuote";
import { parseAmount } from "../components/craft/moneyInput";
import type { RecipeView } from "../components/craft/craftView";
import type { LegReport, RecipeMarginReport } from "../core/craftRecipes";

let fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fail++;
};
const near = (a: number | null | undefined, b: number) => a != null && Math.abs(a - b) < 1e-9;
const throws = (fn: () => unknown): boolean => {
  try {
    fn();
    return false;
  } catch (e: unknown) {
    return e instanceof Error;
  }
};
/** Whole orbs cost the same as expected quantities unless a case says otherwise. */
const q = (over: Partial<TryQuote> = {}): TryQuote => {
  const quote = { baseDiv: 1, materialsDiv: 1, hitRate: 0.5, saleDiv: 10, basesListed: 1000, ...over };
  return { entryDiv: quote.baseDiv + quote.materialsDiv, ...quote };
};

// --- outcome ---
{
  const two = budgetOutcome(q(), 5);
  ok("whole attempts only: 5 div at 2 a try buys 2", two?.attempts === 2);
  ok("chance of at least one hit in 2 at 50% = 75%", near(two?.chance, 0.75));
  // hit on try 1 (50%): 10−2; hit on try 2 (25%): 10−4; none (25%): −4
  ok("average profit stops at the first hit", near(two?.expectedDiv, 0.5 * 8 + 0.25 * 6 - 0.25 * 4), String(two?.expectedDiv));
  ok("all misses lose what was spent, not the whole budget", two?.worstDiv === 4);
  ok("one attempt equals EV per attempt", near(budgetOutcome(q(), 2)?.expectedDiv, evOf(q())));
  ok("budget under one attempt → null", budgetOutcome(q(), 1.99) === null);
  ok("a certain hit never spends past the first try", near(budgetOutcome(q({ hitRate: 1 }), 20)?.expectedDiv, 8));
  const scarce = budgetOutcome(q({ hitRate: 0.03, basesListed: 10 }), 400);
  ok("attempts stop at the listed bases", scarce?.attempts === 10 && scarce.limit === "listed" && scarce.chance < 0.5);
  ok("a budget below the supply is not capped", budgetOutcome(q({ basesListed: 10 }), 4)?.limit === "budget");
  const typed = budgetOutcome(q({ hitRate: 0.2, saleDiv: 20, basesListed: null }), 20);
  ok("a base with no known supply buys one attempt, not ten", typed?.attempts === 1 && typed.limit === "unknown-supply" && near(typed.chance, 0.2));
  ok("an exactly affordable attempt survives float division", budgetOutcome(q({ baseDiv: 0.1, materialsDiv: 0 }), 0.1 * 3)?.attempts === 3);
  // 50 div base + 0.35 of a 100 div orb: 85 on average, 150 in hand for the first attempt
  const wholeOrb = q({ baseDiv: 50, materialsDiv: 35, entryDiv: 150, saleDiv: 1000 });
  ok("an average that fits is not enough when the first whole orb does not", budgetOutcome(wholeOrb, 149) === null);
  ok("the first attempt pays for whole orbs, later ones the average", budgetOutcome(wholeOrb, 150)?.attempts === 1 && budgetOutcome(wholeOrb, 234)?.attempts === 1 && budgetOutcome(wholeOrb, 235)?.attempts === 2);
  ok("over budget names what the first attempt needs", rankByBudget([{ key: "w", quote: wholeOrb, trusted: true }], 100).overBudget[0]?.costDiv === 150);
  ok("zero cost throws", throws(() => budgetOutcome(q({ baseDiv: 0, materialsDiv: 0 }), 1)));
  ok("zero hit rate throws", throws(() => budgetOutcome(q({ hitRate: 0 }), 5)));
}

// --- lists ---
{
  const row = (key: string, quote: TryQuote | null, trusted = true): BudgetInput => ({ key, quote, trusted });
  const rows = [
    row("likely-small", q()),
    row("likely-big", q({ saleDiv: 20 })),
    row("risky", q({ hitRate: 0.05, saleDiv: 500 })),
    row("edge", q({ hitRate: 0.5, baseDiv: 3, saleDiv: 9 })), // one attempt, exactly 50%
    row("dear", q({ baseDiv: 50, saleDiv: 500 })),
    row("dear-less", q({ baseDiv: 20, saleDiv: 500 })),
    row("losing", q({ saleDiv: 3 })),
    row("break-even", q({ saleDiv: 4 })),
    row("thin", q(), false),
    row("unpriced", null, false),
  ];
  const r = rankByBudget([...rows].reverse(), 5);
  const keys = (xs: ReadonlyArray<{ row: BudgetInput }>): string => xs.map((x) => x.row.key).join(",");
  ok("likely: 50% counts, by average profit", keys(r.likely) === "likely-big,likely-small,edge", keys(r.likely));
  ok("a big EV on a long shot is risky, not recommended", keys(r.risky) === "risky");
  ok("over budget, cheapest first", keys(r.overBudget) === "dear-less,dear");
  ok("break-even is not an offer", r.losing.map((x) => x.key).sort().join(",") === "break-even,losing");
  ok("untrusted prices are held back", r.untrusted.map((x) => x.key).join(",") === "thin");
  const total = r.likely.length + r.risky.length + r.overBudget.length + r.losing.length + r.untrusted.length + r.unpriced.length;
  ok("every recipe lands in exactly one list", total === rows.length);
}

// --- money ---
{
  const rates = { exaltPerDivine: 400, chaosPerDivine: 40 };
  ok("80 chaos at 40 per div = 2 div", moneyToDiv({ amount: 80, unit: "chaos" }, rates) === 2);
  ok("no rate → null, never a guess", moneyToDiv({ amount: 80, unit: "chaos" }, { ...rates, chaosPerDivine: null }) === null);
  ok("decimal comma", parseAmount("1,5") === 1.5);
  ok("thousands separators, as the app prints them", parseAmount("1,200") === 1200 && parseAmount("1 200") === 1200 && parseAmount("1,200.5") === 1200.5);
  ok("zero, negative, text and empty are refused", ["0", "-3", "abc", " ", "1,2,3"].every((t) => parseAmount(t) === null));
}

// --- scan + own price ---
{
  const NOW = 1_800_000_000_000;
  const leg = (priceDiv: number, over: Partial<LegReport> = {}): LegReport => ({
    priceDiv, samples: 10, total: 30, searchUrl: "u", outliersDropped: 0, unresolvedStats: [], icon: null, floorDiv: null,
    percentile: null, sampled: 20, method: "comparable-median", band: { p25: 7, p50: 9, p75: 11 }, relaxed: false, unrated: 0, ...over,
  });
  const report = (over: Partial<RecipeMarginReport>): RecipeMarginReport => ({
    key: "r", status: "ok", base: leg(2), result: leg(9), materials: [], materialsDiv: 3, hitRate: 0.4, evDiv: 0, marginPct: 0,
    error: null, valuation: "comparable-result", returnFlagged: false, nearMiss: null, hitRateBasis: "unknown", hitRateN: 0, ...over,
  });
  const line = (totalDiv: number | null): RecipeView["liveMaterials"][number] => ({ id: "m", label: "m", qty: 1, unitDiv: totalDiv, totalDiv, source: "ninja", ageMin: 1 });
  const recipe = (over: Partial<RecipeView>): RecipeView =>
    ({ key: "r", purpose: "sell", report: null, gate: { ok: false, reasons: ["leg-failed"] }, scanStale: false, liveMaterials: [line(1)], provenance: { hitRate: { effective: 0.25 } }, ...over }) as RecipeView;
  const rates = { exaltPerDivine: 400, chaosPerDivine: 40 };
  const own = { base: { amount: 1, unit: "div", at: NOW }, sale: { amount: 400, unit: "chaos", at: NOW } } as const;

  const scanned = quoteRecipe(recipe({ report: report({}), gate: { ok: true, reasons: [] } }), own, rates, NOW);
  ok("a scanned price beats the typed one", scanned.quote?.baseDiv === 2 && scanned.quote.saleDiv === 9 && !scanned.own.base && !scanned.own.sale);
  ok("a scanned recipe uses today's materials (1), not the scan's (3), and the scan's gate", scanned.quote?.materialsDiv === 1 && scanned.trusted);
  const gated = { report: report({ base: leg(5), result: leg(100), materialsDiv: 10, hitRate: 0.5, evDiv: 35 }), gate: { ok: true, reasons: [] } };
  const dearer = quoteRecipe(recipe({ ...gated, liveMaterials: [line(60)] }), undefined, rates, NOW);
  ok("materials that got dearer since the scan turn the offer into a loss", near(dearer.evDiv, -15) && !isCraftable(dearer) && rankByBudget([dearer], 70).losing.length === 1);
  const cheaper = quoteRecipe(recipe({ ...gated, liveMaterials: [line(9.9)] }), undefined, rates, NOW);
  ok("panel and list agree on what one attempt needs", near(cheaper.quote?.entryDiv, 14.9) && near(cheaper.cost.knownDiv, 14.9) && rankByBudget([cheaper], 15).likely.length === 1);
  const gap = quoteRecipe(recipe({ ...gated, liveMaterials: [line(null)] }), undefined, rates, NOW);
  ok("a scan does not hide a material with no price today", gap.quote === null && gap.missing.join(",") === "materials" && !gap.cost.complete);
  // the server's side of the same sum: what ranks, what Home shows and what the gate checks
  const scan = report({ base: leg(5), result: leg(29), materialsDiv: 10, hitRate: 0.5, evDiv: -0.5, marginPct: -3 });
  const today = repriceReport(scan, [line(9)]);
  ok("a scan that lost money pays at today's materials, on the server too", near(today.evDiv, 0.5) && rankGate(today).ok && today.materialsDiv === 9);
  const client = quoteRecipe(recipe({ report: today, liveMaterials: [line(9)], gate: rankGate(today) }), undefined, rates, NOW);
  ok("server and client agree on the EV", near(client.evDiv, today.evDiv) && isCraftable(client));
  const thinSale = repriceReport(report({ base: leg(1), result: leg(96, { total: 9 }), materialsDiv: 4, hitRate: 0.5 }), [line(3)]);
  ok("cheaper materials can push a return over 10x: the few-listings gate sees it", thinSale.returnFlagged && !rankGate(thinSale).ok);
  const lost = repriceReport(scan, [line(null)]);
  ok("a material with no price today takes the report out of the ranking", lost.status === "missing-materials" && lost.evDiv === 0 && /no price today for: m/.test(lost.error ?? "") && !rankGate(lost).ok);
  // nobody states how many Chaos Orbs the +2 gloves take: one priced orb is a floor, never the bill
  const chaos = { ...line(1), label: "Chaos Orb", countUnknown: true as const };
  const stored = repriceReport(scan, [chaos]);
  ok("a report stored before its recipe lost the count stops ranking", stored.status === "unknown-cost" && stored.evDiv === 0 && stored.nearMiss === null && !rankGate(stored).ok);
  const floor = quoteRecipe(recipe({ report: stored, liveMaterials: [chaos] }), own, rates, NOW);
  ok("an unknown count: no EV, no offer, no cost level", floor.quote === null && floor.evDiv === null && !isCraftable(floor) && !floor.cost.complete && floor.cost.tier === "incomplete");
  ok("its floor is still shown, with the reason", near(floor.cost.knownDiv, 6) && floor.missing.join(",") === "known count of Chaos Orb");
  ok("own prices cannot complete it either", !isCraftable(quoteRecipe(recipe({ liveMaterials: [chaos] }), own, rates, NOW)));
  const failed = report({ status: "leg-failed", result: null });
  ok("a failed scan is left as it was", repriceReport(failed, [line(9)]) === failed);
  ok("day-old material prices do not rank", materialsHeld([{ ...line(1), ageMin: 3000 }]).length === 1 && materialsHeld([line(1)]).length === 0);

  const unscanned = quoteRecipe(recipe({}), own, rates, NOW);
  ok("never scanned: own prices, today's materials, live hit rate", unscanned.trusted && near(unscanned.quote?.saleDiv, 10) && unscanned.quote?.materialsDiv === 1 && unscanned.quote.hitRate === 0.25);
  ok("no own price: says what is missing", quoteRecipe(recipe({}), undefined, rates, NOW).missing.join(",") === "base,sale price");
  ok("a typed price without a rate is still missing", quoteRecipe(recipe({}), own, { exaltPerDivine: 400, chaosPerDivine: null }, NOW).missing.join(",") === "sale price");
  ok("an unpriced material blocks the quote", quoteRecipe(recipe({ liveMaterials: [line(null)] }), own, rates, NOW).quote === null);

  const half = report({ status: "leg-failed", result: null });
  ok("own sale + sound scanned base is trusted", quoteRecipe(recipe({ report: half }), own, rates, NOW).trusted);
  ok("own sale does not excuse an old scanned base", !quoteRecipe(recipe({ report: half, scanStale: true }), own, rates, NOW).trusted);
  const thin = report({ status: "leg-failed", base: leg(2, { total: 3 }), result: null });
  ok("own sale does not excuse a thin scanned base", !quoteRecipe(recipe({ report: thin }), own, rates, NOW).trusted);
  const later = NOW + OWN_PRICE_MAX_AGE_MS + 1;
  ok("a forgotten own price is not ranked", !quoteRecipe(recipe({}), own, rates, later).trusted);
  ok("nor does it complete the cost of one try", quoteRecipe(recipe({}), own, rates, NOW).cost.complete && !quoteRecipe(recipe({}), own, rates, later).cost.complete);
  ok("old material prices are not ranked", !quoteRecipe(recipe({ liveMaterials: [{ ...line(1), ageMin: 3000 }] }), own, rates, NOW).trusted);
  const whale = report({ status: "leg-failed", base: null, result: leg(400, { total: 9 }) });
  ok("own base + a too-good scanned sale on few listings is held", !quoteRecipe(recipe({ report: whale }), own, rates, NOW).trusted);
  const legacy = report({ status: "leg-failed", base: null, valuation: "floor-percentile" });
  ok("own base + a legacy scanned sale is held", !quoteRecipe(recipe({ report: legacy }), own, rates, NOW).trusted);
  const bigOrb = quoteRecipe(recipe({ liveMaterials: [{ ...line(3.5), qty: 0.35, unitDiv: 10 }] }), own, rates, NOW);
  ok("the quote carries the list's one-try figure: own base + a whole orb", near(bigOrb.quote?.entryDiv, 11) && near(bigOrb.quote?.materialsDiv, 3.5));
  const partial = quoteRecipe(recipe({}), { base: own.base }, rates, NOW);
  ok("one typed price shows before the rest is known", partial.baseDiv === 1 && partial.quote === null);
}

console.log(fail === 0 ? "\nALL PASS" : `\n${fail} FAILED`);
process.exit(fail === 0 ? 0 : 1);
