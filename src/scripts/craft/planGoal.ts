/* Plans the cheapest way to an item the player describes. No network.
 * Run: npm run craft:plan-goal -- --goal goal.json --materials <file> --quotes <dir> [--sword-prices <file>]
 *      [--hour 5] [--resale] [--sale 0.8] [--owned-worth 2] [--assume id=v] [--steps 12] [--simulate 20000] [--state-cap 400000] [--no-close-calls] [--json plan.json] [--turning-prices]
 * The goal file: { label, itemClass, base, ilvl, wanted: [{ side, anyOf: [{ mod, minTier?, minValue? }], required? }], enough?,
 *   extras?: [{ side, anyOf, worth: div or null, from? }] (welcome, not needed: another mod or a better tier; null = worth what measured asks say, where they do, else unknown),
 *   owned?: { rarity, mods: [{ text, side, tier?, kind? }], openPrefix?, openSuffix? } } (core/craft/engine/goal.ts).
 * --hour: what an hour of the player's handling is worth in div. At 0 only money counts, and the plan may roll thousands of bases.
 * The plan and its cost never count on selling a miss. --resale states beside them what the misses would bring at the --sale share of the ask.
 * --owned-worth: what the item in hand would sell for in div, where the measured prices don't say.
 * --turning-prices: also finds, for the document, at what price of each --assume material the answer changes (some 20 solves each).
 * --reading: plans under another reading of an open rule, by its id in core/craft/engine/ruleOptions.ts.
 * CRAFT_WEIGHTS_PATH must name the private weight table. */
import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod/v3";
import { config } from "../../config/env";
import { compileTarget } from "../../core/craft/engine/compile";
import { DEFAULT_SCOPE } from "../../core/craft/engine/actions";
import { OwnedItemSchema } from "../../core/craft/engine/corpus/replay";
import { buildPlanDocument } from "../../core/craft/engine/documentBuild";
import { DETAIL_PLAIN, GoalSchema, goalTarget, unknownExtras } from "../../core/craft/engine/goal";
import { buildGoalWorlds } from "../../core/craft/engine/goalPlan";
import { reachesPrice, withMeasuredExtras, worthOver } from "../../core/craft/engine/measuredExtras";
import { solveBest, type PlanInput, type StartOption } from "../../core/craft/engine/plan";
import { HANDLING, PER_HOUR } from "../../core/craft/engine/handling";
import { amountOf } from "../../core/craft/engine/prices";
import { aimText, div, expectedText, planText, resaleText } from "../../core/craft/engine/report";
import { perfectText } from "../../core/craft/engine/orbGrades";
import { ASSUMPTIONS, forPlayers, searchLimits, textOf, unpricedMods } from "../../core/craft/engine/remarks";
import { rulesOf } from "../../core/craft/engine/ruleOptions";
import type { TargetSpec } from "../../core/craft/engine/target";
import { repricedWorlds, turningPrice } from "../../core/craft/engine/turningPrices";
import { planCraft } from "../../core/craft/engine/verdict";
import { classWeights, loadWeightTable } from "../../core/craft/engine/weights";
import { BOW_RUNE } from "../../core/craft/targets/physicalBow";
import { loadCraftCatalog } from "../../core/tools/craftmoves/catalog";
import { bowRune, materialPrices, parseAssumption, readMaterials, readQuotes } from "./planInputs";
import { playDocument, playedText } from "./followDocument";
import { simulateWeapon } from "./simulateWeapon";
import { askedWorth, bowMarket, finishedMarket, marketSale, marketStarts, marketValuer, ownedStart, swordMarket, type WeaponMarket } from "./weaponMarket";

const argv = process.argv.slice(2);
const values = (flag: string): string[] => argv.flatMap((a, i) => (a === flag && argv[i + 1] ? [argv[i + 1]!] : []));
const required = (flag: string): string => {
  const v = values(flag)[0];
  if (!v) throw new Error(`${flag} is required`);
  return v;
};

const FileSchema = z.object({ owned: OwnedItemSchema.optional() });
const raw: unknown = JSON.parse(readFileSync(required("--goal"), "utf8"));
const [goal, { owned }] = [GoalSchema.parse(raw), FileSchema.parse(raw)];
const materials = readMaterials(required("--materials"));
const prices = materialPrices(materials, new Map(values("--assume").map(parseAssumption)));
const saleShare = Number(values("--sale")[0] ?? 0.8);
const resale = argv.includes("--resale");
/** Another reading of an open rule. A plan document states the usual ones, so it is never written under another. */
const reading = values("--reading")[0];
if (reading && argv.includes("--json")) throw new Error("--json writes the plan under the usual reading only");
const cat = loadCraftCatalog();
const weights = classWeights(loadWeightTable(config.craftWeightsPath), goal.itemClass);

function marketOf(): WeaponMarket {
  if (goal.itemClass === "Bows") return bowMarket(cat, readQuotes(required("--quotes")), materials.league, goal.base);
  if (goal.itemClass === "Two Hand Swords") return swordMarket(required("--sword-prices"), materials.league, goal.base);
  throw new Error(`no base prices and no odds for ${goal.itemClass}`);
}
const market = marketOf();

/** Bases the market has a price for, plus the item in hand. Its price is what it would sell for, if anybody knows. */
function startsOf(spec: TargetSpec): StartOption[] {
  const targetAt = (ilvl: number): ReturnType<typeof compileTarget> => compileTarget({ cat, spec: { ...spec, ilvl }, weights });
  const bought = marketStarts(cat, market, targetAt).filter((s) => amountOf(s.price) != null);
  if (!owned) return bought;
  const target = targetAt(goal.ilvl);
  const typed = values("--owned-worth")[0];
  const { start, read } = ownedStart(cat, target, owned, valuer(target), materials.league, typed == null ? null : Number(typed));
  if (read.length > 0) console.log(`Read about the owned item: ${read.join("; ")}`);
  if (start.price.status === "unknown") console.log(`The item you own has no price: ${start.price.reason}. State one with --owned-worth to plan from it.`);
  return [start, ...bought];
}

const saleTerms = { cat, league: materials.league, saleShare, rune: bowRune(prices) };
const valuer = marketValuer(market, saleTerms);
const shared = { cat, weights, prices, scope: DEFAULT_SCOPE, stateCap: Number(values("--state-cap")[0] ?? 400_000), ...(reading ? { rules: rulesOf(reading) } : {}) } as const;
const hour = Number(values("--hour")[0] ?? 5);
const began = Date.now();
/** The goal with better tiers and more damage in it, the finest first; empty where no measured ask tells what they are worth. */
const asked = askedWorth(cat, market, saleTerms, goal);
const finer = [true, false].flatMap((apart) => {
  const g = asked && withMeasuredExtras(cat, goal, asked.by, apart);
  const target = g && compileTarget({ cat, spec: goalTarget(cat, g).spec, weights });
  return target && reachesPrice(target, asked!.of(target)) ? [g] : [];
});
const finest = buildGoalWorlds(cat, goal, shared, startsOf, finer);
const over = asked && finer.includes(finest.goal) ? worthOver(finest.spec, finest.worlds, asked.of) : null;
const worth = over == null ? null : { of: asked!.of, over };
/** Without a worth the finer goal has nothing to tell apart. */
const made = worth || finest.goal === goal ? finest : buildGoalWorlds(cat, goal, shared, startsOf);
const forSale = finishedMarket(market, saleTerms);
const input: PlanInput = { ...shared, spec: made.spec, starts: made.starts, goal: "own-use", valuer, runes: saleTerms.rune, ...(worth ? { worth } : {}), rate: hour / PER_HOUR, ...(forSale ? { finishedMarket: forSale } : {}) };
const plan = planCraft(input, { closeCalls: !argv.includes("--no-close-calls"), walks: 2_000 }, made.worlds);

const all = [...made.worlds.values()];
const count = (of: (w: (typeof all)[number]) => number): string => all.reduce((n, w) => n + of(w), 0).toLocaleString("en-US");
const unknown = unknownExtras(made.goal).map((x) => forPlayers(`Nobody said what this is worth, so the plan does not aim for it, and an item with it may be worth more: ${x}.`));
const targets = all.map((w) => w.ctx.target);
const isPriced = (id: string): boolean => worth != null && asked!.by(id) != null;
const leftOut = [...searchLimits(targets), ...unpricedMods(cat, targets, isPriced, " on an item like this one"), ...unknown, ...made.leftOut.map((text) => ({ text, plain: DETAIL_PLAIN[made.detail] }))];
console.log(`GOAL: ${goal.label} (${goal.base}, item level ${goal.ilvl}), ${materials.league}\n${made.spec.evidence.map((e) => `  - ${e}`).join("\n")}`);
console.log(`${count((w) => w.graph.states.length)} reachable items, ${count((w) => w.graph.edges.reduce((n, e) => n + e.length, 0))} choices, detail "${made.detail}".${made.leftOut.length > 0 ? `\nLeft out: ${made.leftOut.join(" ")}` : ""}${unknown.map((x) => `\n${x.text}`).join("")}`);
console.log(planText(input, plan, Number(values("--steps")[0] ?? 12)));
/** What better items count for, and where the dearest orbs pay for them. */
const better = [
  ...(worth ? [forPlayers(`The plan also pays for more damage than the goal needs, up to what sellers ask more for it. These are asks, not sales${asked!.without.length > 0 ? `, and of items without ${asked!.without.join(", ")}` : ""}.`)]
    : goal.extras.some((x) => x.worth != null) ? [] : [forPlayers("Nobody measured what a better version of this item is asked at, so the plan pays nothing for better tiers or more mods.")]),
  ...perfectText(plan, prices),
  ...(plan.best ? [forPlayers(aimText(plan, plan.best))] : []),
  ...(market.itemClass === "Bows" && plan.buying && plan.buying.notInDps.length > 0 ? [forPlayers("The runes put in at the end add physical damage. Whether other runes suit this bow better was not worked out.")] : []),
];
console.log(`\n${better.map(textOf).join("\n")}`);
const bestFacts = plan.best && plan.facts.find((f) => f.startId === plan.best!.start.id);
if (resale && plan.best && bestFacts) console.log(`\n${resaleText(plan.best, bestFacts, saleShare)}`);
console.log(`Planned in ${Math.round((Date.now() - began) / 1000)} s.`);

const runs = Number(values("--simulate")[0] ?? 0);
if (runs > 0 && plan.best) {
  const { best } = plan;
  const valueOf = valuer(best.world.ctx.target);
  const least = (hour / PER_HOUR) * HANDLING.sell;
  const r = simulateWeapon({ route: best, prices, runs, seed: 11, sale: marketSale(market, saleTerms, best.world.ctx.target), ...(resale ? { sellsMiss: (s) => (valueOf(s).value ?? 0) > least } : {}) });
  const { money, seconds, misses } = best.spent!;
  const sold = resale ? `; misses sell for ${div(r.meanSale)} +- ${div(r.saleError)} against ${div(misses.money)} planned (mods the goal does not name count for nothing in the plan)` : "";
  console.log(`Simulator: spends ${div(r.meanSpend)} +- ${div(r.spendError)} against ${div(money)} planned${sold}; handling ${(r.seconds / PER_HOUR).toFixed(2)} against ${((seconds + (resale ? misses.seconds : 0)) / PER_HOUR).toFixed(2)} hours; ${r.bases.toFixed(1)} bases per finished item, ${(100 * r.fullHit).toFixed(1)}% finished.`);
}

const json = values("--json")[0];
if (json) {
  const turns = (): NonNullable<ReturnType<typeof turningPrice>>[] => values("--assume").map((a) => parseAssumption(a)[0]).flatMap((id) => turningPrice(prices, id, (at) => {
    const tried = { ...input, prices: at };
    const best = solveBest(tried, repricedWorlds(made.worlds, at));
    return best && { input: tried, best };
  }) ?? []);
  const doc = buildPlanDocument({
    id: "goal", title: goal.label, league: materials.league, now: Date.now(), cat, weights, bases: [{ base: market.name, input, plan }], saleShares: [],
    sales: [...market.magic.map((m) => ({ id: `magic-${m.step}`, label: `magic ${market.name}, ${m.step}%+ physical`, quote: m.quote })), ...(market.finished.length > 0 ? market.finished : market.steps.map((s) => ({ id: `rare-${s.at}`, label: `rare, ${s.at}+ physical DPS`, quote: s.quote })))],
    otherMaterials: market.itemClass === "Bows" ? BOW_RUNE.materials : [],
    assumptions: [forPlayers(`An hour of your time counts as ${hour} div.`), forPlayers("Every base and every orb counts in full. What failed items could sell for is not taken off."), ...ASSUMPTIONS], leftOut, missShare: saleShare,
    ...(argv.includes("--turning-prices") ? { turningPrices: turns() } : {}),
    notes: [...(plan.best ? [forPlayers(expectedText(plan.best))] : []), ...better, ...made.spec.evidence],
  });
  writeFileSync(json, `${JSON.stringify(doc)}\n`);
  console.log(`Plan document written to ${json}`);
  if (runs > 0 && plan.best) console.log(playedText(doc, playDocument(doc, { route: plan.best, prices, runs, seed: 13, sale: marketSale(market, saleTerms, plan.best.world.ctx.target) })));
}
