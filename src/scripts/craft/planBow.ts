/* Prints the craft engine's full plan for a physical bow from given price files. No network.
 * Run: npm run craft:plan-bow -- --materials <file> --quotes <dir> [--sale 0.8,0.6] [--goal sell|own-use]
 *      [--min-pdps 550] [--simulate 20000] [--traces 20000] [--assume sanguine-iron=0.8:0.6:1.2]
 *      [--no-close-calls] [--finishing] [--steps 12] [--json plan.json] [--merge-tiers] [--turning-prices]
 * --reading: plans under another reading of an open rule, by its id in core/craft/engine/ruleOptions.ts.
 * --merge-tiers: flat and hybrid physical as one kind each. Faster, but the best tiers are then valued like the rest.
 * --turning-prices: also finds, for the document, at what price of each --assume material the answer changes (some 20 solves each).
 * --json writes the plan at the first --sale share as one document (core/craft/engine/planDocument.ts).
 * CRAFT_WEIGHTS_PATH must name the private weight table. */
import { writeFileSync } from "node:fs";
import { config } from "../../config/env";
import { loadCraftCatalog } from "../../core/tools/craftmoves/catalog";
import { unknownPrice } from "../../core/craft/pricing/contract";
import { DEFAULT_SCOPE } from "../../core/craft/engine/actions";
import type { CompiledTarget } from "../../core/craft/engine/compile";
import { priceForLevel, supplyOf } from "../../core/craft/engine/coverage";
import { bestBase, buildPlanDocument, SALE_SHARES, shareRow, type PlannedBase } from "../../core/craft/engine/documentBuild";
import type { PlanDocument } from "../../core/craft/engine/planDocument";
import { rateOf } from "../../core/craft/engine/effort";
import { bestRoute, buildWorlds, nearAnswer, scoreOf, solveBest, type NearAnswer, type PlanInput, type Route, type StartOption, type Worlds } from "../../core/craft/engine/plan";
import { makeOrBuy } from "../../core/craft/engine/makeOrBuy";
import { amountOf, type EngineQuote, type MaterialPrices } from "../../core/craft/engine/prices";
import { div, planText, profitText, rankingText, UNPRICED_NOTE } from "../../core/craft/engine/report";
import { ASSUMPTIONS, forPlayers, searchLimits, textOf, unpricedMods } from "../../core/craft/engine/remarks";
import { rulesOf } from "../../core/craft/engine/ruleOptions";
import { makeState } from "../../core/craft/engine/state";
import { repricedWorlds, turningPrice, withPrice, type TurningPrice } from "../../core/craft/engine/turningPrices";
import { detailsOf, planCraft } from "../../core/craft/engine/verdict";
import { addsDamage } from "../../core/craft/engine/weaponRolls";
import { sideOfMods, weaponValuer, type WeaponSaleInput, type WeaponValuer } from "../../core/craft/engine/weaponValue";
import { classWeights, loadWeightTable } from "../../core/craft/engine/weights";
import { withTopTiers } from "../../core/craft/targets/physicalPrefixes";
import { BOW_BASES, BOW_KEY_BANDS, BOW_RUNE, BOW_SIDE_MODS, BOW_WHITES, physicalBow, type BowBase } from "../../core/craft/targets/physicalBow";
import { bowTraces } from "./bowTraces";
import { playDocument, playedText } from "./followDocument";
import { simulateWeapon } from "./simulateWeapon";
import type { SideMod } from "../../core/craft/engine/weaponValue";
import { bowRune, bowSideMods, dpsSteps, materialPrices, parseAssumption, readMaterials, readQuotes } from "./planInputs";

const argv = process.argv.slice(2);
const values = (flag: string): string[] => argv.flatMap((a, i) => (a === flag && argv[i + 1] ? [argv[i + 1]!] : []));
const required = (flag: string): string => {
  const v = values(flag)[0];
  if (!v) throw new Error(`${flag} is required`);
  return v;
};

const materials = readMaterials(required("--materials"));
const quotes = readQuotes(required("--quotes"));
const prices = materialPrices(materials, new Map(values("--assume").map(parseAssumption)));
const goal = values("--goal")[0] === "own-use" ? "own-use" : "sell";
/** Another reading of an open rule. A plan document states the usual ones, so it is never written under another. */
const reading = values("--reading")[0];
if (reading && argv.includes("--json")) throw new Error("--json writes the plan under the usual reading only");
const minPdps = Number(values("--min-pdps")[0] ?? 550);
const shares = (values("--sale")[0] ?? "0.8").split(",").map(Number);
const cat = loadCraftCatalog();
const spec = argv.includes("--merge-tiers") ? physicalBow() : withTopTiers(physicalBow());
const weights = classWeights(loadWeightTable(config.craftWeightsPath), spec.itemClass);
const steps = dpsSteps(quotes);
const sideMods = bowSideMods(cat, quotes);
const rune = bowRune(prices);

/** What an item of this level costs, or an error when the search never looked at such items. */
const quoteOf = (id: string, ilvl: number): EngineQuote => {
  const found = quotes.get(id);
  return found ? priceForLevel(found, ilvl) : unknownPrice(materials.league, `${id} was not measured`);
};

/** The listings a base's price was read from. */
const listed = (id: string): Pick<StartOption, "supply"> => {
  const found = quotes.get(id);
  return found ? { supply: supplyOf(found) } : {};
};

/** A bought magic base is planned with a dead second mod: what a listing usually has. */
const startsOf = (b: BowBase): StartOption[] => [
  ...BOW_WHITES.map((w): StartOption => ({ id: `${b.id}-white-${w.ilvl}`, label: `white ${b.name}, item level ${w.ilvl}`, ilvl: w.ilvl, state: makeState({ rarity: "N" }), price: quoteOf(`${b.id}-${w.search}`, w.ilvl), ...listed(`${b.id}-${w.search}`) })),
  ...BOW_KEY_BANDS.map((k): StartOption => ({ id: `${b.id}-${k.classId}`, label: `magic ${b.name} with ${k.step}%+ physical, item level ${k.ilvl}`, ilvl: k.ilvl, state: makeState({ rarity: "M", prefix: [k.classId], suffix: ["ns1"] }), price: quoteOf(`${b.id}-magic-${k.step}`, k.ilvl), boughtMinimum: k.step, ...listed(`${b.id}-magic-${k.step}`) })),
];

/** `sellBases` false: a magic bow has no value of its own, which shows what finishing one is worth. */
const saleInput = (b: BowBase, saleShare: number, sellBases: boolean): Omit<WeaponSaleInput, "target"> => ({
  cat, base: b.stats, league: materials.league, steps, sideMods, saleShare, rune, magic: !sellBases ? [] : BOW_KEY_BANDS.map((k) => ({ at: k.step, quote: quoteOf(`${b.id}-magic-${k.step}`, k.ilvl) })),
});

const shared = { cat, spec, weights, goal, prices, scope: DEFAULT_SCOPE, stateCap: 400_000, ...(reading ? { rules: rulesOf(reading) } : {}) } as const;
/** Both bases roll the same mods and start from the same items, so one graph per item level serves them. */
const worlds = buildWorlds({ ...shared, starts: startsOf(BOW_BASES[0]!) });
const targets = [...worlds.values()].map((w) => w.ctx.target);
const sideOf = sideOfMods(sideMods);
const limits = [...searchLimits(targets), ...unpricedMods(cat, targets, (id) => addsDamage(cat.mods[id]!) || sideOf(id) != null)];

function inputFor(b: BowBase, saleShare: number, sellBases = true): PlanInput {
  const sale = saleInput(b, saleShare, sellBases);
  const base = { ...shared, starts: startsOf(b) };
  const valuers = new WeakMap<CompiledTarget, WeaponValuer>();
  const valuer = (target: CompiledTarget): WeaponValuer => {
    const made = valuers.get(target) ?? weaponValuer({ ...sale, target });
    valuers.set(target, made);
    return made;
  };
  if (goal === "sell") return { ...base, valuer };
  const step = steps.find((s) => s.at === minPdps);
  if (!step) throw new Error(`--min-pdps must be a measured step: ${steps.map((s) => s.at).join(", ")}`);
  return { ...base, valuer, buyFinished: step.quote, acceptable: (s, t) => s.rarity === "R" && (valuer(t)(s).pdps ?? 0) >= minPdps };
}

const sideText = (m: SideMod): string => `${BOW_SIDE_MODS.find((x) => x.id === m.id)!.label}: ${m.adds.map((a) => `${a.at}+ ${div(a.value)} (${div(a.low)} to ${div(a.high)})`).join(", ") || "not measured"}`;

/** Below its first measured step a side mod counts for nothing: unknown, not worthless. */
const UNMEASURED = `What these mods add was only measured on strong bows: ${sideMods.flatMap((m) => (m.adds[0] ? [`${BOW_SIDE_MODS.find((x) => x.id === m.id)!.label} from ${m.adds[0].at} physical DPS`] : [])).join(", ")}. On a weaker bow they count for nothing here, so it may sell for more.`;

function printHeader(): void {
  const all = [...worlds.values()];
  const count = (of: (w: (typeof all)[number]) => number): string => all.reduce((n, w) => n + of(w), 0).toLocaleString("en-US");
  console.log(`PHYSICAL BOW, ${materials.league}. Goal: ${goal === "sell" ? "sell" : `use, at least ${minPdps} physical DPS on average`}`);
  console.log(`Material prices: ${materials.fetchedAt}, ${materials.source}. Bow prices: instant-buyout asks, not sales.`);
  console.log(`Assumed prices: ${values("--assume").join(", ") || "none"}. Weights: ${weights.source}, ${weights.patch}, ${all[0]!.ctx.target.inferredMods.length} tiers inferred.`);
  console.log(`\nTarget:\n${spec.evidence.map((e) => `  - ${e}`).join("\n")}`);
  console.log(`\nAdded to the ask for one side mod, the best one only (range up to the measured difference; the add of the highest measured step at or below the bow's DPS, nothing below the first):`);
  for (const m of sideMods) console.log(`  - ${sideText(m)}`);
  console.log(`  ${UNMEASURED}`);
  console.log(`\nRules assumed:\n${ASSUMPTIONS.map((a) => `  - ${textOf(a)}`).join("\n")}`);
  console.log(`\nLeft out of the search:\n${[...limits, ...spec.leftOut.map((x) => x.why)].map((a) => `  - ${textOf(a)}`).join("\n")}`);
  console.log(`\n${count((w) => w.graph.states.length)} reachable items, ${count((w) => w.graph.edges.reduce((n, e) => n + e.length, 0))} choices, item levels ${[...worlds.keys()].join(" and ")}.`);
}

const [simulated, traced] = [Number(values("--simulate")[0] ?? 0), Number(values("--traces")[0] ?? 0)];

function printBases(share: number): void {
  for (const b of BOW_BASES) {
    const input = inputFor(b, share);
    const lines = makeOrBuy(input, input.starts[0]!, (c) => BOW_KEY_BANDS.some((k) => k.classId === c)).map((m) => `${m.start.label.replace(/^magic .* with /, "")} ${m.make == null ? "can't be rolled" : `costs ${div(m.make)} and ${Math.round(m.bases!)} bases to roll`}, ${m.buy == null ? "price unknown" : `${div(m.buy)} to buy`}`);
    console.log(`  ${b.name}, roll it from ${input.starts[0]!.label} (before what the misses sell for) or buy it: ${lines.join(" | ")}`);
  }
}

/** The same base's plan at the prices shown, as a place to begin. */
const nearOf = (bases: readonly PlannedBase[], name: string): NearAnswer | null => {
  const { plan } = bases.find((x) => x.base === name)!;
  return nearAnswer(plan.best, plan.plans);
};

/** The best plan over both bases for every share in the document's table. */
function saleShares(shown: number, bases: readonly PlannedBase[]): PlanDocument["saleShares"] {
  if (goal !== "sell") return [];
  return SALE_SHARES.flatMap((share) => {
    const best = share === shown ? bestBase(bases).plan.best : bestRoute(BOW_BASES.flatMap((b) => solveBest(inputFor(b, share), worlds, new Map(), nearOf(bases, b.name)) ?? []));
    return best ? [{ share, current: share === shown, ...shareRow(best) }] : [];
  });
}

/**
 * What a price somebody guessed decides, over both bases. A dearer material never raises what a base
 * earns, so a base that earned less at a lower price than another one does now needs no new plan.
 */
function turnsAt(id: string, bases: readonly PlannedBase[]): TurningPrice[] {
  const earned = BOW_BASES.map(() => [] as { price: number; score: number }[]);
  const solveAt = (k: number, at: MaterialPrices, tried: Worlds): { input: PlanInput; best: Route } | null => {
    const b = BOW_BASES[k]!;
    // the same input, so that what every item sells for is not worked out and kept again for each price
    const input = { ...bases.find((x) => x.base === b.name)!.input, prices: at };
    const best = solveBest(input, tried, new Map(), nearOf(bases, b.name));
    earned[k]!.push({ price: amountOf(at.quote(id))!, score: best ? scoreOf(best) : -Infinity });
    return best && { input, best };
  };
  const solveFree = (free: MaterialPrices, tried: Worlds): void => BOW_BASES.forEach((_, k) => void solveAt(k, free, tried));
  // passed on and not named here, so that this half gigabyte is not held while the others are tried
  solveFree(withPrice(prices, id, 0), repricedWorlds(worlds, withPrice(prices, id, 0)));
  const turned = turningPrice(prices, id, (at) => {
    const [tried, price] = [repricedWorlds(worlds, at), amountOf(at.quote(id))!];
    const most = (k: number): number => Math.min(...earned[k]!.filter((x) => x.price <= price).map((x) => x.score));
    let top: { input: PlanInput; best: Route } | null = null;
    for (const k of BOW_BASES.map((_, i) => i).sort((x, y) => most(y) - most(x))) {
      if (top && scoreOf(top.best) > most(k)) continue;
      const made = solveAt(k, at, tried);
      if (made && (!top || scoreOf(made.best) > scoreOf(top.best))) top = made;
    }
    return top;
  });
  return turned ? [turned] : [];
}

function writeJson(path: string, share: number, bases: readonly PlannedBase[]): PlanDocument {
  const now = Date.now();
  const { best } = bestBase(bases).plan;
  const ranked = goal === "sell" && best ? rankingText(bases.flatMap((x) => x.plan.routes), best) : null;
  const doc = buildPlanDocument({
    id: `bow-physical-${goal}`, title: goal === "sell" ? "Physical bow to sell" : `Physical bow to use, at least ${minPdps} physical DPS`, league: materials.league, now, cat, weights, bases,
    saleShares: saleShares(share, bases),
    ...(argv.includes("--turning-prices") ? { turningPrices: values("--assume").flatMap((a) => turnsAt(parseAssumption(a)[0], bases)) } : {}),
    sales: [
      ...steps.map((s) => ({ id: `rare-${s.at}`, label: `rare bow, ${s.at}+ physical DPS`, quote: s.quote })),
      ...BOW_BASES.flatMap((b) => BOW_KEY_BANDS.map((k) => ({ id: `${b.id}-magic-${k.step}`, label: `magic ${b.name}, ${k.step}%+ physical`, quote: quoteOf(`${b.id}-magic-${k.step}`, k.ilvl) }))),
    ],
    otherMaterials: BOW_RUNE.materials.map((m) => ({ id: m.id, label: m.label })),
    assumptions: [forPlayers(`Items sell for ${Math.round(share * 100)}% of the ask.`), ...ASSUMPTIONS, ...sideMods.map(sideText), forPlayers(UNMEASURED)],
    leftOut: [...limits, ...spec.leftOut.map((x) => forPlayers(x.why))],
    notes: [...spec.evidence, ...(ranked ? [forPlayers(ranked)] : []), ...spec.plainNotes.map(forPlayers), { text: UNPRICED_NOTE, plain: "An item worse than the cheapest one we found a price for counts as worth nothing. Sale prices come from what sellers ask, not from what was paid, so you may get more or less." }],
  });
  writeFileSync(path, `${JSON.stringify(doc)}\n`);
  console.log(`\nPlan document written to ${path}`);
  return doc;
}

/** The plans over both bases on paper; what comes back is the best base and its routes, all that a replay needs. */
function printBest(share: number, sellBases: boolean, closeCalls: boolean, stepCount: number, jsonPath?: string): { b: BowBase; routes: readonly Route[]; doc: PlanDocument | null } {
  const made = BOW_BASES.map((b) => {
    const input = inputFor(b, share, sellBases);
    return { b, input, plan: planCraft(input, { closeCalls: false, walks: 2_000 }, worlds) };
  });
  const best = made.find((x) => x.plan === bestBase(made.map((m) => ({ ...m, base: m.b.name }))).plan)!;
  for (const x of made) console.log(`  ${x.b.name}: ${x.plan.best ? `${x.plan.best.start.label}, ${goal === "sell" ? profitText(x.plan.best) : `costs ${div(-x.plan.best.net!)}`}` : "no start with a price"}`);
  if (goal === "sell" && sellBases) printBases(share);
  const full = { ...best.plan, ...detailsOf(best.input, worlds, best.plan.routes, { closeCalls }, best.plan.plans) };
  for (const x of made) {
    console.log(`\n--- ${x.b.name}\n${planText(x.input, x === best ? full : x.plan, x === best ? stepCount : 0)}`);
  }
  const doc = jsonPath ? writeJson(jsonPath, share, made.map((x) => ({ base: x.b.name, input: x.input, plan: x === best ? full : x.plan }))) : null;
  return { b: best.b, routes: best.plan.routes.filter((r) => r.net != null), doc };
}

/** Plays the best base's routes on real items. Runs on its own, so that the plans behind them are no longer held. */
function replay({ b, routes, doc }: ReturnType<typeof printBest>, share: number, sellBases: boolean): void {
  if (goal !== "sell") return;
  const sale = saleInput(b, share, sellBases);
  for (const route of simulated > 0 ? routes : []) {
    const e = route.earnings!;
    const r = simulateWeapon({ route, prices, sale: { ...sale, target: route.world.ctx.target }, runs: simulated, seed: 7 });
    console.log(`Simulator, ${route.start.label}: up to one sale ${r.profit.toFixed(3)} +- ${r.error.toFixed(3)} against ${(e.perBase / (e.sold > 0 ? e.sold : 1)).toFixed(3)} planned; per hour ${((r.profit / r.seconds) * 3600).toFixed(2)} against ${(rateOf(e) * 3600).toFixed(2)}; spend ${r.meanSpend.toFixed(2)}, ${r.bases.toFixed(1)} bases`);
    if (doc?.plan?.startId === route.start.id) console.log(playedText(doc, playDocument(doc, { route, prices, sale: { ...sale, target: route.world.ctx.target }, runs: simulated, seed: 13 })));
  }
  if (traced > 0) for (const route of routes) console.log(`\n${bowTraces({ route, prices, sale: { ...sale, target: route.world.ctx.target }, runs: traced, seed: 9 })}`);
}

printHeader();
const [closeCalls, stepCount] = [!argv.includes("--no-close-calls"), Number(values("--steps")[0] ?? 12)];
for (const [k, share] of shares.entries()) {
  const title = goal === "sell" ? `SALE AT ${Math.round(share * 100)}% OF THE ASK (assumed)` : "OWN USE";
  console.log(`\n${"=".repeat(100)}\n${title}`);
  // close calls cost several more builds and solves, so only the first sale share gets them
  replay(printBest(share, true, k === 0 && closeCalls, k === 0 ? stepCount : 0, k === 0 ? values("--json")[0] : undefined), share, true);
  if (goal !== "sell" || !argv.includes("--finishing")) continue;
  console.log(`\n${"-".repeat(100)}\n${title}, FINISHING ONLY: magic bows are not sold on`);
  replay(printBest(share, false, false, k === 0 ? stepCount : 0), share, false);
}
