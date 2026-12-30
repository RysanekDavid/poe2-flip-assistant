import { getStartMeta } from "../../../db/cxStartQueries";
import type { CraftPlansResponse, ServedPlan } from "../../../lib/craftPlanContract";
import { entityByExchangeId } from "../../entities/load";
import { getDefaultLeague } from "../../leagueState";
import { resolveRates } from "../../rates";
import type { PlanDocument } from "../engine/planDocument";
import { readPlanFolder } from "./planFolder";
import { baseLinks } from "./planLinks";
import { withNames, withRanges } from "./readableNames";

/** Adds what the document leaves to the app: material art, today's rates, the league's age and trade searches. */

/** Every material the page can name: priced, used by a step, paid for a reroll or on the shopping list. */
function materialIds(doc: PlanDocument): string[] {
  const steps = doc.plan?.steps.flatMap((s) => [...(s.action?.materials ?? []), ...(s.action?.reroll?.materials ?? [])]) ?? [];
  const lists = [doc.prices.materials, steps, ...doc.starts.map((s) => s.materials ?? [])];
  return [...new Set(lists.flatMap((list) => list.map((m) => m.id)))];
}

/** Art and directions come from the game catalog; a material it does not know has neither. */
function catalogOf(doc: PlanDocument): Pick<ServedPlan, "icons" | "howTo"> {
  const rows = materialIds(doc).flatMap((id) => {
    const row = entityByExchangeId(id);
    return row ? [[id, row] as const] : [];
  });
  return {
    icons: Object.fromEntries(rows.flatMap(([id, row]) => (row.icon_url ? [[id, row.icon_url]] : []))),
    howTo: Object.fromEntries(rows.map(([id, row]) => [id, { omen: row.kind === "omen", directions: row.directions }])),
  };
}

/**
 * Only what is written for players leaves the server: the engine's own notes quote where it learned
 * things, shares of players and names included.
 */
function forPlayers(doc: PlanDocument): PlanDocument {
  const odds = { ...doc.odds, source: "community table" };
  if (!doc.remarks) return { ...doc, odds, notes: [] };
  return { ...doc, odds, notes: [], assumptions: [], leftOut: [], remarks: doc.remarks.filter((r) => r.audience === "player") };
}

/** What the first screen needs: the steps are most of a document, and one stands in for them all. */
const slim = (doc: PlanDocument): PlanDocument => (doc.plan ? { ...doc, plan: { ...doc.plan, steps: doc.plan.steps.slice(0, 1) } } : doc);

function served(doc: PlanDocument, file: string, nowMs: number, whole: boolean): ServedPlan {
  const rates = resolveRates(doc.league, nowMs)?.rates;
  const start = getStartMeta(doc.league)?.startHour;
  const then = doc.prices.perDivine;
  const read = forPlayers(withRanges(withNames(doc, (id) => entityByExchangeId(id)?.name ?? null)));
  return {
    document: whole ? read : slim(read),
    file,
    whole,
    chaosPerDivine: rates?.chaosPerDivine ?? then?.chaos ?? null,
    exaltPerDivine: then?.exalted ?? rates?.exaltPerDivine ?? null,
    leagueStartMs: start == null ? null : start * 3_600_000,
    ...(whole ? { ...catalogOf(doc), links: baseLinks(doc) } : { icons: {}, howTo: {}, links: {} }),
  };
}

/**
 * A goal solved twice for one league is two files; only the newer one is offered. The folder lists
 * newest first, and two leagues are two different plans.
 */
function newestPerGoal(folder: ReturnType<typeof readPlanFolder>): Array<{ doc: PlanDocument; file: string }> {
  const seen = new Set<string>();
  return folder.plans.flatMap((doc, i) => {
    const goal = JSON.stringify([doc.mode, doc.league, doc.title]);
    if (seen.has(goal)) return [];
    seen.add(goal);
    return [{ doc, file: folder.files[i]! }];
  });
}

/** Every plan, lightly: a whole one is some megabytes and only the chosen one is read. */
export function craftPlans(dir: string, nowMs: number = Date.now()): CraftPlansResponse {
  const folder = readPlanFolder(dir);
  const plans = newestPerGoal(folder).map(({ doc, file }) => served(doc, file, nowMs, false));
  return { state: folder.state, currentLeague: getDefaultLeague(), plans, broken: folder.broken };
}

/** One whole plan by the name the list gave it; the name is only ever matched against the folder's own. */
export function craftPlan(dir: string, file: string, nowMs: number = Date.now()): ServedPlan | null {
  const folder = readPlanFolder(dir);
  const at = folder.files.indexOf(file);
  return at < 0 ? null : served(folder.plans[at]!, file, nowMs, true);
}
