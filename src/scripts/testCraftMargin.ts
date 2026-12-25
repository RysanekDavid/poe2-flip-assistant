/* Synthetic + DB-backed test of the craft-margin engine: EV math, the missing-material failure
 * path, leg-query assembly, and a material-id sanity check against the live DB / a Delirium fixture. */
import "../config/env";
import { priceMaterials, legToQuery } from "../core/craftLegPricing";
import { resultQuery } from "../core/craftResultValuation";
import { computeMargin } from "../core/craftValuation";
import { MATS, ALL_MATERIALS } from "../core/craftMaterials";
import { RECIPES } from "../core/craftRecipes";
import { buildStatIndex } from "../core/statResolver";
import { buildTradeQuery } from "../lib/tradeLink";
import { getDb } from "../db/database";
import type { CraftRecipe, LegReport, RecipeMarginReport, RecipeStatSpec } from "../core/craftRecipes";
import { assembleReport, blockUnknownCost, buildReport, shouldAlert } from "../core/craftMargin";
import { prefillCosts } from "../core/craftPrefill";
import { rankGate } from "../core/craftValuation";
import { runScannerCases } from "./craftScannerCases";
import type { MaterialPrice } from "../db/craftQueries";
import type { StatOption } from "../api/tradeMeta";

let fail = 0;
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const ok = (name: string, cond: boolean, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fail++;
};

// --- computeMargin: EV = hitRate × result − base − materials; margin = EV / cost × 100 ---
{
  const { evDiv, marginPct, returnFlagged } = computeMargin(1, 20, 3, 0.35); // cost 4, ev 0.35*20-4 = 3
  ok("computeMargin EV = 3", Math.abs(evDiv - 3) < 1e-9, String(evDiv));
  ok("computeMargin margin = 75%", Math.abs(marginPct - 75) < 1e-9, String(marginPct));
  ok("computeMargin: a sane return is not flagged", returnFlagged === false);
  const neg = computeMargin(5, 8, 2, 0.5); // cost 7, ev 4-7 = -3
  ok("computeMargin negative EV = -3", Math.abs(neg.evDiv + 3) < 1e-9, String(neg.evDiv));
  ok("computeMargin zero cost → 0% (no divide-by-zero)", computeMargin(0, 10, 0, 0.5).marginPct === 0);
}

// --- priceMaterials: ninja price, manual fallback, and the fail-loud missing path ---
{
  const recipe: CraftRecipe = {
    key: "t",
    label: "t",
    domain: "jewel",
    base: { label: "b", stats: [], note: "" },
    result: { label: "r", stats: [], note: "" },
    materials: [
      { material: MATS.exalted, qtyPerAttempt: 2 }, // priced from the map
      { material: MATS.potentLiquidContempt, qtyPerAttempt: 1, manualPriceDiv: 0.02 }, // manual fallback
      { material: { id: "nonexistent-mat", label: "X", group: "currency" }, qtyPerAttempt: 1 }, // missing
    ],
    hitRate: 0.5,
    guide: { goal: "", shopping: "", marketCheck: "", phases: [], brick: "" },
    preview: { base: "Emerald", ilvl: 1, start: { rarity: "Normal", lines: [] }, steps: [] },
  };
  const prices = new Map<string, MaterialPrice>([
    ["exalted", { itemId: "exalted", itemName: "Exalted Orb", priceDiv: 0.005, icon: null, change7d: null, spark7d: null, ageMin: 1 }],
  ]);
  const { lines, missing } = priceMaterials(recipe, prices);
  ok("missing lists the unpriced material", missing.length === 1 && missing[0] === "nonexistent-mat", missing.join(","));
  const exLine = lines.find((l) => l.id === "exalted")!;
  ok("ninja material total = unit × qty", exLine.source === "ninja" && Math.abs(exLine.totalDiv! - 0.01) < 1e-9, String(exLine.totalDiv));
  const manLine = lines.find((l) => l.id === MATS.potentLiquidContempt.id)!;
  ok("manual fallback → source manual, total 0.02", manLine.source === "manual" && Math.abs(manLine.totalDiv! - 0.02) < 1e-9, String(manLine.totalDiv));
  const missLine = lines.find((l) => l.id === "nonexistent-mat")!;
  ok("missing material has null price (not 0)", missLine.unitDiv === null && missLine.totalDiv === null);
}

// --- legToQuery: resolves stat texts, reports unresolved (never silent), carries pdpsMin/category ---
{
  const CATALOG: StatOption[] = [
    { id: "explicit.stat_phys", text: "#% increased Physical Damage", group: "explicit" },
    { id: "explicit.stat_as_local", text: "#% increased Attack Speed (Local)", group: "explicit" },
    { id: "explicit.stat_crit_local", text: "#% increased Critical Hit Chance", group: "explicit" },
  ];
  const idx = buildStatIndex(CATALOG);
  const bow = RECIPES.find((r) => r.key === "bow_amanamu")!;
  const { query: q, unresolved } = legToQuery(bow.result, idx);
  ok("bow result carries pdpsMin 360", q.pdpsMin === 360, String(q.pdpsMin));
  ok("bow result category weapon.bow", q.category === "weapon.bow", q.category);
  ok("bow result reports no unresolved stats", unresolved.length === 0, unresolved.join(","));
  // the %phys stat lives on the BASE leg (you buy a %phys base; the result is valued by pdps)
  const baseLeg = legToQuery(bow.base, idx);
  ok("bow base resolved its phys stat", (baseLeg.query.stats ?? []).length === 1, String((baseLeg.query.stats ?? []).length));
  // an unresolvable target text must be surfaced (so alerts suppress + UI warns), not silently dropped
  const widened = legToQuery(
    { label: "x", category: "weapon.bow", stats: [{ text: "#% increased Physical Damage", min: 100 }, { text: "totally fake stat", min: 1 }], note: "" },
    idx,
  );
  ok("unresolved stat surfaced", widened.unresolved.length === 1 && widened.unresolved[0] === "totally fake stat", widened.unresolved.join(","));
  ok("resolved stat still applied alongside the unresolved one", (widened.query.stats ?? []).length === 1, String((widened.query.stats ?? []).length));
  // buildTradeQuery must translate pdpsMin → equipment_filters.pdps.min (the tradeLink change)
  const raw = buildTradeQuery({ category: "weapon.bow", pdpsMin: 250 }) as {
    filters?: { equipment_filters?: { filters?: { pdps?: { min?: number } } } };
  };
  const pdps = raw.filters?.equipment_filters?.filters?.pdps?.min;
  ok("buildTradeQuery emits equipment_filters.pdps.min = 250", pdps === 250, String(pdps));
  // trade2 data/filters (read 2026-10-01): equipment "ar" = Armour; type "ilvl" is a min/max filter
  type Filters = { filters?: { equipment_filters?: { filters?: { ar?: { min?: number } } }; type_filters?: { filters?: { ilvl?: { min?: number; max?: number } } } } };
  const armour = buildTradeQuery({ type: "Tawhoan Tower Shield", arMin: 1900 }) as Filters;
  ok("buildTradeQuery emits equipment_filters.ar.min = 1900", armour.filters?.equipment_filters?.filters?.ar?.min === 1900, JSON.stringify(armour.filters));
  const exact80 = buildTradeQuery({ type: "Dueling Wand", ilvlMin: 80, ilvlMax: 80 }) as Filters;
  const ilvl = exact80.filters?.type_filters?.filters?.ilvl;
  ok("buildTradeQuery emits type_filters.ilvl {min 80, max 80}", ilvl?.min === 80 && ilvl.max === 80, JSON.stringify(ilvl));
  const maxOnly = (buildTradeQuery({ ilvlMax: 80 }) as Filters).filters?.type_filters?.filters?.ilvl;
  ok("an ilvl cap alone sends only max", maxOnly?.max === 80 && maxOnly.min === undefined, JSON.stringify(maxOnly));
  const shield = RECIPES.find((r) => r.key === "shield_armour_fracture")!;
  ok("legToQuery carries the shield result's arMin", legToQuery(shield.result, idx).query.arMin === 1900);
  const lottery = RECIPES.find((r) => r.key === "wand_ilvl80_perfect_orb_lottery")!;
  ok("legToQuery carries the lottery base's ilvl cap", legToQuery(lottery.base, idx).query.ilvlMax === 80);
}


// --- stat groups: a named group is searched exactly; a missing one widens VISIBLY ---
{
  const CATALOG: StatOption[] = [
    { id: "pseudo.plus3", text: "# to Level of all Spell Skills", group: "pseudo" },
    { id: "explicit.plus3", text: "# to Level of all Spell Skills", group: "explicit" },
    { id: "fractured.plus3", text: "# to Level of all Spell Skills", group: "fractured" },
    { id: "explicit.proj", text: "# to Level of all Projectile Skills", group: "explicit" },
    { id: "pseudo.res", text: "+#% total Elemental Resistance", group: "pseudo" },
  ];
  const idx = buildStatIndex(CATALOG);
  const q = (stats: RecipeStatSpec[]) => legToQuery({ label: "x", stats, note: "" }, idx);
  ok("group fractured → the fractured id", q([{ text: "# to Level of all Spell Skills", group: "fractured" }]).query.stats?.[0]?.id === "fractured.plus3");
  ok("no group → explicit preferred over a pseudo listed first", q([{ text: "# to Level of all Spell Skills" }]).query.stats?.[0]?.id === "explicit.plus3");
  ok("group pseudo → the pseudo id", q([{ text: "+#% total Elemental Resistance", group: "pseudo" }]).query.stats?.[0]?.id === "pseudo.res");
  const fallback = q([{ text: "# to Level of all Projectile Skills", group: "fractured", min: 2 }]);
  ok("missing fractured twin → searched as explicit", fallback.query.stats?.[0]?.id === "explicit.proj");
  ok("…and surfaced as unresolved (gates the report), never silent", fallback.unresolved.length === 1 && /no fractured stat/.test(fallback.unresolved[0] ?? ""), fallback.unresolved.join(","));
  const twins = buildStatIndex([
    { id: "explicit.local", text: "#% increased Critical Hit Chance", group: "explicit" },
    { id: "explicit.global", text: "#% increased Critical Hit Chance", group: "explicit" },
  ]);
  const either = legToQuery({ label: "x", stats: [{ text: "#% increased Critical Hit Chance", min: 37 }], note: "" }, twins).query;
  const ids = either.anyOf?.[0]?.filters.map((f) => `${f.id}:${f.min}`).join();
  ok("one text naming two trade stats asks for either, never picks one", either.stats?.length === 0 && either.anyOf?.[0]?.min === 1 && ids === "explicit.local:37,explicit.global:37", ids);
}

// --- result queries: strict = every stat at the recipe's own mins; relaxed = tier-1 only; always
//     instant-buyout, never mirrored, putrefaction results corrupted ---
{
  const CATALOG: StatOption[] = [
    { id: "explicit.ms", text: "#% increased Movement Speed", group: "explicit" },
    { id: "pseudo.res", text: "+#% total Elemental Resistance", group: "pseudo" },
  ];
  const idx = buildStatIndex(CATALOG);
  const boots = RECIPES.find((r) => r.key === "boots_putrefaction")!;
  const strict = resultQuery(boots.result, { idx }, false).query;
  ok("strict result search keeps tier-1 AND tier-2 stats", (strict.stats ?? []).map((f) => f.id).join(",") === "explicit.ms,pseudo.res");
  ok("strict mins are the recipe's sellable-tier floors, unrelaxed (30 / 60)", strict.stats?.[0]?.min === 30 && strict.stats?.[1]?.min === 60, JSON.stringify(strict.stats));
  ok("result search is instant-buyout and never mirrored", strict.instantBuyout === true && strict.mirrored === false);
  const relaxed = resultQuery(boots.result, { idx }, true).query;
  ok("relaxed result search drops tier-2 support stats", (relaxed.stats ?? []).map((f) => f.id).join(",") === "explicit.ms");
  const putrefaction = RECIPES.filter((r) => r.materials.some((m) => m.material.id === MATS.omenPutrefaction.id));
  ok("putrefaction recipes found", putrefaction.length === 5, putrefaction.map((r) => r.key).join(","));
  ok("every putrefaction result leg searches CORRUPTED comparables", putrefaction.every((r) => resultQuery(r.result, { idx }, false).query.corrupted === true));
  ok("base legs stay uncorrupted", putrefaction.every((r) => legToQuery(r.base, idx).query.corrupted === false));
}

// --- a tier floor is never widened into the tier below: a fractured +3 search stays ≥ 3 ---
{
  // one catalog entry per spec'd text in the spec'd group, so every recipe stat resolves exactly
  const specs = RECIPES.flatMap((r) => [...r.base.stats, ...r.result.stats]);
  const catalog = new Map(specs.map((st) => [`${st.group ?? "explicit"}|${st.text}`, st]));
  const idx = buildStatIndex(
    [...catalog.keys()].map((k) => {
      const [group, text] = k.split("|") as [string, string];
      return { id: `${group}.${text}`, text, group };
    }),
  );
  const amulet = RECIPES.find((r) => r.key === "amulet_fracture_plus3")!;
  for (const tier1Only of [false, true]) {
    const plus3 = resultQuery(amulet.result, { idx }, tier1Only).query.stats?.[0];
    ok(`fracture +3 ${tier1Only ? "relaxed" : "strict"} search: fractured stat, min stays 3`, plus3?.id.startsWith("fractured.") === true && plus3.min === 3, JSON.stringify(plus3));
  }
  const drifted = RECIPES.filter((r) => {
    const sent = (resultQuery(r.result, { idx }, false).query.stats ?? []).map((f) => f.min ?? null);
    return sent.join(",") !== r.result.stats.map((st) => st.min ?? null).join(",");
  });
  ok("every result leg sends exactly the recipe's mins", drifted.length === 0, drifted.map((r) => r.key).join(","));
}

// --- result-leg data: every result leg defines its archetype; tiers only on result legs ---
{
  const undefinedArchetype = RECIPES.filter(
    (r) => !r.result.stats.some((st) => st.tier !== 2) && r.result.pdpsMin == null && r.result.esMin == null && r.result.evMin == null && r.result.arMin == null,
  );
  ok("every result leg has a tier-1 stat or a pdps/ES/EV/Armour floor", undefinedArchetype.length === 0, undefinedArchetype.map((r) => r.key).join(","));
  ok("no base leg carries a result tier", RECIPES.every((r) => r.base.stats.every((st) => st.tier == null)));
}

// --- no exchange rates: the tick fails TRANSIENTLY before spending a trade2 search ---
async function noRatesIsTransient(): Promise<void> {
  const ctx = { idx: buildStatIndex([]), rates: null, cred: { poesessid: "" }, currencyDiv: new Map<string, number>(), attemptStats: new Map() };
  // rates are checked BEFORE the base leg, so no search is spent (with an empty POESESSID a base
  // search would fail with a POESESSID error instead)
  const bare: CraftRecipe = { ...RECIPES[0]!, materials: [] };
  const built = await buildReport(bare, ctx, new Map());
  ok(
    "rates outage: transient leg-failed report, base never priced",
    built.transient && built.report.status === "leg-failed" && built.report.base === null && /no exchange rates/.test(built.report.error ?? ""),
    built.report.error ?? "",
  );
}

// --- engine bugs become a visible leg-failed report, never an exception that aborts a sweep ---
{
  const shell: RecipeMarginReport = {
    key: "t", status: "ok", base: null, result: null, materials: [], materialsDiv: 1, hitRate: 0.3, evDiv: 0, marginPct: 0,
    error: null, valuation: "comparable-result", returnFlagged: false, nearMiss: null, hitRateBasis: "unknown", hitRateN: 0,
  };
  const leg = (over: Partial<LegReport>): LegReport => ({
    priceDiv: 10, samples: 10, total: 30, searchUrl: "u", outliersDropped: 0, unresolvedStats: [], icon: null, floorDiv: null,
    percentile: null, sampled: 20, method: "comparable-median", band: { p25: 8, p50: 10, p75: 12 }, relaxed: false, unrated: 0, ...over,
  });
  const good = assembleReport(shell, leg({ priceDiv: 1, method: "floor-percentile", band: null }), leg({}));
  ok("priced legs → ok report with EV and near-miss", good.report.status === "ok" && near(good.report.evDiv, 1) && good.report.nearMiss?.costDiv === 2);
  const bandless = assembleReport(shell, leg({ priceDiv: 1 }), leg({ band: null }));
  ok(
    "result leg without a band → leg-failed naming the engine error, legs kept, not transient",
    bandless.report.status === "leg-failed" && /engine error — comparable result leg has no band/.test(bandless.report.error ?? "") &&
      bandless.report.base !== null && bandless.report.result !== null && !bandless.transient,
    bandless.report.error ?? "",
  );
  const zeroMedian = assembleReport(shell, leg({ priceDiv: 1 }), leg({ band: { p25: 0, p50: 0, p75: 0 } }));
  ok("near-miss on a zero median → leg-failed, not a throw", zeroMedian.report.status === "leg-failed" && /engine error/.test(zeroMedian.report.error ?? ""));

  // a material nobody counted makes the bill a floor: the legs stay, the margin and the rank do not
  const gloves = RECIPES.find((r) => r.key === "gloves_projectile_plus2")!;
  const rich = assembleReport(shell, leg({ priceDiv: 1, method: "floor-percentile", band: null }), leg({ priceDiv: 500, band: { p25: 400, p50: 500, p75: 600 } }));
  const blocked = blockUnknownCost(gloves, rich).report;
  ok("unknown count → status unknown-cost with no EV", blocked.status === "unknown-cost" && blocked.evDiv === 0 && blocked.marginPct === 0 && blocked.nearMiss === null);
  ok("…states the floor and names the material", /at least 2\.0 div/.test(blocked.error ?? "") && /Chaos Orb/.test(blocked.error ?? ""), blocked.error ?? "");
  ok("…is neither ranked nor alerted", !rankGate(blocked).ok && !shouldAlert(blocked));
  ok("a fully counted recipe passes through untouched", blockUnknownCost(RECIPES[0]!, rich) === rich);
  const prefill = prefillCosts(blocked, {}, { totalDiv: 1, missing: [], unknownCount: ["Chaos Orb"] });
  ok("…and its materials cost is never prefilled", !prefill.ok && prefill.needs.join() === "matsCostDiv" && /no known count for: Chaos Orb/.test(prefill.error));

  const counter = legToQuery(
    { label: "x", stats: [{ text: "# Suffix Modifiers", max: 1, group: "pseudo" }], note: "" },
    buildStatIndex([{ id: "pseudo.suffixes", text: "# Suffix Modifiers", group: "pseudo" }]),
  ).query.stats?.[0];
  ok("a stat's max reaches the trade filter", counter?.id === "pseudo.suffixes" && counter.max === 1 && counter.min === undefined);
}

// --- recipe integrity: 36 recipes, valid hitRate, every material has a positive expected qty ---
{
  ok("36 curated recipes", RECIPES.length === 36, String(RECIPES.length));
  const badRate = RECIPES.filter((r) => !(r.hitRate > 0 && r.hitRate <= 1));
  ok("all hitRates in (0,1]", badRate.length === 0, badRate.map((r) => r.key).join(","));
  const badQty = RECIPES.flatMap((r) => r.materials).filter((m) => !(m.qtyPerAttempt > 0));
  ok("all material qtyPerAttempt > 0", badQty.length === 0, badQty.map((m) => m.material.id).join(","));
}

// --- material-id sanity: every MATS id must exist in the live DB, or (Delirium) in the fixture ---
{
  // The full live Delirium set (probed from the ninja endpoint); Delirium isn't in the pre-existing
  // DB until the new category has been polled, so its ids are verified against this fixture instead.
  const DELIRIUM_FIXTURE = new Set([
    "potent-liquid-contempt", "ancient-potent-liquid-contempt", "ancient-concentrated-liquid-isolation",
    "ancient-concentrated-liquid-suffering", "ancient-diluted-liquid-greed", "ancient-diluted-liquid-ire",
    "ancient-liquid-disgust", "ancient-liquid-envy", "ancient-liquid-paranoia", "ancient-potent-liquid-ferocity",
    "ancient-concentrated-liquid-fear", "ancient-liquid-despair", "ancient-potent-liquid-melancholy",
    "concentrated-liquid-isolation", "concentrated-liquid-suffering", "diluted-liquid-ire", "liquid-despair",
    "liquid-envy", "liquid-paranoia", "potent-liquid-ferocity", "concentrated-liquid-fear", "diluted-liquid-greed",
    "diluted-liquid-guilt", "ancient-diluted-liquid-guilt", "liquid-disgust", "potent-liquid-melancholy",
  ]);

  let dbIds: Set<string> | null = null;
  try {
    const rows = getDb().prepare("SELECT DISTINCT item_id FROM price_snapshots").all() as Array<{ item_id: string }>;
    dbIds = new Set(rows.map((r) => r.item_id));
  } catch (e) {
    console.log(`WARN  DB unavailable — skipping non-Delirium id check (${e instanceof Error ? e.message : e})`);
  }

  const badDelirium = ALL_MATERIALS.filter((m) => m.group === "delirium" && !DELIRIUM_FIXTURE.has(m.id));
  ok("all Delirium material ids in the live fixture", badDelirium.length === 0, badDelirium.map((m) => m.id).join(","));

  if (dbIds && dbIds.size > 0) {
    const missing = ALL_MATERIALS.filter((m) => m.group !== "delirium" && !dbIds!.has(m.id));
    ok("all non-Delirium material ids present in the live DB", missing.length === 0, missing.map((m) => m.id).join(","));
  } else {
    console.log("WARN  DB empty/absent — non-Delirium id check skipped");
  }
}

noRatesIsTransient()
  .then(() => runScannerCases(ok))
  .then(() => {
    console.log(fail === 0 ? "\nALL PASS" : `\n${fail} FAILED`);
    process.exit(fail === 0 ? 0 : 1);
  })
  .catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
