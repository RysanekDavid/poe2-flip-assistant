/* Scores the craft engine on expert decision cases. No network. Never point it at held-out cases while the engine is being worked on.
 * Run: npm run craft:score -- --cases <dir> --materials <file> --quotes <dir> [--sword-prices <file>] [--sale 1] [--assume id=v]
 *      [--hour 5] [--simulate 20000] [--case <videoId>] [--state-cap 250000] [--check]
 * Every case is read before the first one is scored; --check stops there. A decision is judged by what it still costs to finish the
 * item the case set out to make, one to stop or sell by sale prices. The acceptance bar is printed at the end: exit code 2 when it
 * is not passed, 1 when a case could not be read or scored.
 * CRAFT_WEIGHTS_PATH must name the private weight table. */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { config } from "../../config/env";
import { loadCraftCatalog } from "../../core/tools/craftmoves/catalog";
import type { QuoteEnd } from "../../core/craft/engine/prices";
import type { PlanInput } from "../../core/craft/engine/plan";
import { div } from "../../core/craft/engine/report";
import { PER_HOUR } from "../../core/craft/engine/handling";
import { judgeBar, type CaseResult } from "../../core/craft/engine/corpus/bar";
import { readGoal, scoreCaseOnGoal, type GoalCaseScore, type GoalScoreInput, type Play } from "../../core/craft/engine/corpus/scoreGoal";
import { parseCase, type CraftCase } from "../../core/craft/engine/corpus/schema";
import type { Row } from "../../core/craft/engine/corpus/row";
import { readSale, scoreCase, type SaleScore, type ScoreInput } from "../../core/craft/engine/corpus/score";
import { rowText, summaryText } from "../../core/craft/engine/corpus/summary";
import type { TargetSpec } from "../../core/craft/engine/target";
import { classWeights, loadWeightTable } from "../../core/craft/engine/weights";
import { physicalBow } from "../../core/craft/targets/physicalBow";
import { physicalTwoHandSword } from "../../core/craft/targets/physicalTwoHandSword";
import { bowRune, materialPrices, parseAssumption, readMaterials, readQuotes } from "./planInputs";
import { playChoice, playPlan } from "./playChoice";
import { bowMarket, marketStarts, marketValuer, swordMarket, type WeaponMarket } from "./weaponMarket";

const argv = process.argv.slice(2);
const values = (flag: string): string[] => argv.flatMap((a, i) => (a === flag && argv[i + 1] ? [argv[i + 1]!] : []));
const required = (flag: string): string => {
  const v = values(flag)[0];
  if (!v) throw new Error(`${flag} is required`);
  return v;
};

const dir = required("--cases");
// the full path: "." inside a held-out folder is held out too
if (/holdout|hold\b/i.test(resolve(dir)) && !argv.includes("--acceptance")) throw new Error("these are held-out cases: only the acceptance run may read them (--acceptance)");
const materials = readMaterials(required("--materials"));
const prices = materialPrices(materials, new Map(values("--assume").map(parseAssumption)));
const saleShare = Number(values("--sale")[0] ?? 1);
const cat = loadCraftCatalog();
const table = loadWeightTable(config.craftWeightsPath);
const stateCap = Number(values("--state-cap")[0] ?? 250_000);
const runs = Number(values("--simulate")[0] ?? 20_000);
const timePrice = Number(values("--hour")[0] ?? 5) / PER_HOUR;

interface Profile {
  spec: TargetSpec;
  market: WeaponMarket;
}

function profileOf(c: CraftCase): Profile | string {
  if (c.itemClass === "Bows") return { spec: physicalBow(), market: bowMarket(cat, readQuotes(required("--quotes")), materials.league, c.base) };
  if (c.itemClass !== "Two Hand Swords") return `no target and no weights for ${c.itemClass}`;
  const path = values("--sword-prices")[0];
  if (!path) return "no prices for two-hand swords (--sword-prices)";
  const market = swordMarket(path, materials.league, c.base);
  return { spec: physicalTwoHandSword(market.name), market };
}

const rune = bowRune(prices);
/** `rares` and `magics`: which end of the measured asks to use. */
const valuerOf = (p: Profile, rares: QuoteEnd, magics: QuoteEnd): PlanInput["valuer"] => marketValuer(p.market, { cat, league: materials.league, saleShare, rune, rares, magics });
const ENDS: ReadonlyArray<[QuoteEnd, QuoteEnd]> = [["low", "low"], ["low", "high"], ["high", "low"], ["high", "high"]];

const saleInput = (p: Profile): ScoreInput => ({ cat, spec: p.spec, prices, weights: classWeights(table, p.spec.itemClass), stateCap: 400_000 });
const goalInput = (p: Profile): GoalScoreInput => ({ cat, weights: classWeights(table, p.spec.itemClass), prices, stateCap, timePrice, base: p.market.name, marketStarts: (targetAt) => marketStarts(cat, p.market, targetAt) });

interface Loaded {
  file: string;
  case: CraftCase;
  profile: Profile;
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Reads one file as far as scoring will: its form, its goal, its items and every expert move. Null: not for this engine. */
function load(file: string, skipped: string[]): Loaded | null {
  const c = parseCase(JSON.parse(readFileSync(join(dir, file), "utf8")), file);
  const only = values("--case");
  const profile = only.length > 0 && !only.includes(c.videoId) ? "not asked for (--case)" : profileOf(c);
  if (typeof profile === "string") {
    skipped.push(`${file}: ${profile}`);
    return null;
  }
  const goal = readGoal(goalInput(profile), c);
  if ("why" in goal) throw new Error(goal.why);
  readSale(cat, saleInput(profile), c);
  return { file, case: c, profile };
}

/** All cases are read before any is scored, so a bad one can't spoil a run that may only happen once. */
function loadAll(): { cases: Loaded[]; skipped: string[] } {
  const [cases, skipped, bad]: [Loaded[], string[], string[]] = [[], [], []];
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".json")) {
      skipped.push(`${file}: not a case file`);
      continue;
    }
    try {
      const made = load(file, skipped);
      if (made) cases.push(made);
    } catch (e) {
      bad.push(`${file}: ${messageOf(e)}`);
    }
  }
  if (bad.length > 0) throw new Error(`nothing was scored: ${bad.length} case(s) can't be read\n${bad.join("\n")}`);
  return { cases, skipped };
}

/** The simulator gives up on a plan it can't follow to an end. That is a result to print, not a reason to lose the case. */
function simulated<T>(run: () => T): { made: T } | { broke: string } {
  try {
    return { made: run() };
  } catch (e) {
    if (!(e instanceof Error) || !e.message.startsWith("simulator:")) throw e;
    return { broke: e.message };
  }
}

/** Both choices played on real items. The same odds and prices as the engine's: a check of its sums, not of its choice. */
function played(row: Row, play: Play): Row {
  const both = simulated(() => [play.engineId, play.expertId].map((id, i) => playChoice(cat, play, id, timePrice, runs, 31 + i)));
  if ("broke" in both) return { ...row, notes: [...row.notes, `not played: ${both.broke}`] };
  const [engine, expert] = both.made;
  const gap = expert!.cost + play.wasted - engine!.cost;
  const note = `simulator, on the engine's own odds and prices: engine ${div(engine!.cost)}, expert ${div(expert!.cost + play.wasted)}, difference ${div(gap)} +- ${div(Math.hypot(expert!.error, engine!.error))}`;
  return { ...row, notes: [...row.notes, note] };
}

/** The whole craft from the base the case bought: its bill, and the planner's figure checked. */
function playedPlan(goal: GoalCaseScore): { money: number | null; planner: CaseResult["planner"] } {
  const { route } = goal;
  if (!route || runs <= 0) return { money: null, planner: null };
  const whole = simulated(() => playPlan(cat, route, goal.prices, timePrice, runs, 7));
  if ("broke" in whole) {
    console.log(`  the plan from "${route.start.label}" was not played: ${whole.broke}`);
    return { money: null, planner: { broke: whole.broke } };
  }
  return { money: whole.made.money, planner: { planned: -route.net!, simulated: whole.made.cost, error: whole.made.error } };
}

function rowsOf(goal: GoalCaseScore, sale: SaleScore): Row[] {
  return goal.decisions.map((d) => {
    if (!("sale" in d)) return d.play && runs > 0 ? played(d.row, d.play) : d.row;
    const row = sale.rows.find((r) => r.n === d.n)!;
    return { ...row, notes: [`judged at sale prices: ${d.sale}`, ...row.notes] };
  });
}

function scoreOne({ case: c, profile }: Loaded): CaseResult {
  const goal = scoreCaseOnGoal(goalInput(profile), c);
  if ("why" in goal) throw new Error(goal.why);
  const toSell = new Set(goal.decisions.flatMap((d) => ("sale" in d ? [d.n] : [])));
  const priced = { case: c, valuer: valuerOf(profile, "value", "value"), ends: ENDS.map(([r, m]) => valuerOf(profile, r, m)) };
  const sale: SaleScore = toSell.size > 0 ? scoreCase(cat, saleInput(profile), priced, toSell) : { rows: [], plan: { checked: 0, illegal: [] } };
  const rows = rowsOf(goal, sale);
  console.log(`  goal: ${goal.wanted.join(" + ")}${[...goal.notes, ...goal.derived].map((n) => `\n  note: ${n}`).join("")}\n  starting over: ${goal.restart}; search detail "${goal.detail}"`);
  console.log(rows.map(rowText).join("\n"));
  const plan = { checked: goal.plan.checked + sale.plan.checked, illegal: [...goal.plan.illegal, ...sale.plan.illegal] };
  const whole = playedPlan(goal);
  const creator = c.economics?.totalCostDiv ?? null;
  return {
    videoId: c.videoId, itemClass: c.itemClass, rows, derived: goal.derived, plan, failed: null,
    bill: creator == null ? null : { creator, engine: whole.money },
    planner: whole.planner,
  };
}

const failedCase = ({ case: c }: Loaded, why: string): CaseResult => ({ videoId: c.videoId, itemClass: c.itemClass, rows: [], derived: [], plan: { checked: 0, illegal: [] }, bill: null, planner: null, failed: why });

const { cases, skipped } = loadAll();
console.log(`all ${cases.length} case(s) read, ${skipped.length} file(s) skipped`);
if (!argv.includes("--check")) {
  const results = cases.map((made) => {
    const began = Date.now();
    console.log(`\n${made.case.videoId} (${made.case.itemClass}, ${made.case.base ?? "base not stated"})`);
    try {
      return scoreOne(made);
    } catch (e) {
      // the other cases are still scored: the failure is printed, counted against the bar and ends the run with code 1
      console.log(`  FAILED: ${messageOf(e)}`);
      process.exitCode = 1;
      return failedCase(made, messageOf(e));
    } finally {
      console.log(`  scored in ${Math.round((Date.now() - began) / 1000)} s`);
    }
  });
  console.log(`${summaryText(results, skipped)}\nPrices typed in, not measured: ${values("--assume").join(", ") || "none"}.\nCosts include the player's time at ${values("--hour")[0] ?? 5} div per hour of handling; misses bring nothing.`);
  if (!judgeBar(results).passed) process.exitCode ||= 2;
}
