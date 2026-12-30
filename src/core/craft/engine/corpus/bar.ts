import type { PlanCheck } from "./legality";
import { BAR, TIE_CAP_DIV, TIE_SHARE } from "./rules";
import type { Row } from "./row";

/** The whole acceptance bar over scored cases. A criterion nobody could measure is not a passed one. */

export interface CaseResult {
  videoId: string;
  itemClass: string;
  rows: readonly Row[];
  /** What the case leaves unsaid about its goal; empty when it states it. */
  derived: readonly string[];
  plan: PlanCheck;
  /** What the creator says the craft cost, and what the engine expects it to cost; money only. */
  bill: { creator: number; engine: number | null } | null;
  /** Expected cost to finish: the planner's figure and the simulator's, with its standard error. */
  planner: { planned: number; simulated: number; error: number } | { broke: string } | null;
  /** Why the case could not be scored. */
  failed: string | null;
}

export interface Counted {
  videoId: string;
  derived: boolean;
  row: Row;
}

export interface Tally {
  /** Scorable, with a choice to make, one of each item and choice. */
  counted: readonly Counted[];
  duplicates: readonly Counted[];
  forced: readonly Counted[];
  unscorable: readonly Counted[];
}

const agrees = ({ row }: Counted): boolean => row.verdict.kind === "agree";
const keyOf = (x: Counted, itemClass: string): string => (x.row.by === "base" ? `base|${x.videoId}` : `${itemClass}|${x.row.item}|${x.row.expert.id}`);

export function tally(cases: readonly CaseResult[]): Tally {
  const counted = new Map<string, Counted>();
  const out = { duplicates: [] as Counted[], forced: [] as Counted[], unscorable: [] as Counted[] };
  for (const c of cases) {
    for (const row of c.rows) {
      const x: Counted = { videoId: c.videoId, derived: c.derived.length > 0, row };
      if (row.verdict.kind === "forced") out.forced.push(x);
      else if (row.verdict.kind === "unscorable") out.unscorable.push(x);
      else {
        const key = keyOf(x, c.itemClass);
        const first = counted.get(key);
        if (!first) counted.set(key, x);
        // the same choice scored two ways counts as the worse one
        else if (agrees(first) && !agrees(x)) {
          counted.set(key, x);
          out.duplicates.push(first);
        } else out.duplicates.push(x);
      }
    }
  }
  return { counted: [...counted.values()], ...out };
}

export const share = (list: readonly Counted[]): number | null => (list.length === 0 ? null : list.filter(agrees).length / list.length);

/**
 * "Always do what experts do most at this stage", over the same decisions. The most common action is
 * read off these very decisions, which favours the baseline. Base choices are left out: a baseline
 * can't know which base a case bought.
 */
export function baseline(counted: readonly Counted[]): { engine: number | null; baseline: number | null; common: ReadonlyMap<string, string> } {
  const rows = counted.filter((x) => x.row.by !== "base");
  const common = new Map<string, string>();
  for (const stage of new Set(rows.map((x) => x.row.stage ?? "?"))) {
    const uses = new Map<string, number>();
    for (const x of rows.filter((y) => (y.row.stage ?? "?") === stage)) uses.set(x.row.expert.id ?? "?", (uses.get(x.row.expert.id ?? "?") ?? 0) + 1);
    common.set(stage, [...uses].sort((a, b) => b[1] - a[1])[0]![0]);
  }
  const hits = rows.filter((x) => x.row.expert.id === common.get(x.row.stage ?? "?")).length;
  return { engine: share(rows), baseline: rows.length === 0 ? null : hits / rows.length, common };
}

export type Status = "pass" | "fail" | "not measured";

export interface Criterion {
  name: string;
  status: Status;
  detail: string;
}

const pct = (n: number | null): string => (n == null ? "-" : `${Math.round(n * 100)}%`);
const met = (ok: boolean): Status => (ok ? "pass" : "fail");

/** Fails on one failure, else is unmeasured on one unmeasured, else passes; with nothing to judge, unmeasured. */
function overAll(name: string, parts: ReadonlyArray<{ status: Status; text: string }>, nothing: string): Criterion {
  if (parts.length === 0) return { name, status: "not measured", detail: nothing };
  const status = parts.some((p) => p.status === "fail") ? "fail" : parts.some((p) => p.status === "not measured") ? "not measured" : "pass";
  return { name, status, detail: parts.map((p) => p.text).join("; ") };
}

function agreement(t: Tally): Criterion[] {
  const value = share(t.counted);
  const name = `agreement of at least ${pct(BAR.agreement)} (same action, or within ${TIE_SHARE * 100}% and ${TIE_CAP_DIV} div)`;
  return [
    { name, status: value == null ? "not measured" : met(value >= BAR.agreement), detail: `${t.counted.filter(agrees).length} of ${t.counted.length} decisions, ${pct(value)}` },
    { name: `at least ${BAR.decisions} decisions`, status: met(t.counted.length >= BAR.decisions), detail: `${t.counted.length} counted, from ${new Set(t.counted.map((x) => x.videoId)).size} case(s); the case files do not name creators, so "4 or more creators" is checked by hand` },
  ];
}

function moves(cases: readonly CaseResult[]): Criterion {
  const illegal = cases.flatMap((c) => [...c.plan.illegal, ...c.rows.flatMap((r) => (r.illegal ? [r.illegal] : []))]);
  const checked = cases.reduce((n, c) => n + c.plan.checked, 0);
  return { name: "no illegal engine move", status: checked === 0 ? "not measured" : met(illegal.length === 0), detail: `${illegal.length} illegal; ${checked} moves of the plans checked, and every move shown below` };
}

function bases(t: Tally): Criterion {
  const all = t.counted.filter((x) => x.row.by === "base");
  const unread = t.unscorable.filter((x) => x.row.by === "base").length;
  const parts = all.length === 0 ? [] : [{ status: met(all.every(agrees)), text: `${all.filter(agrees).length} of ${all.length} the same base${unread ? `, ${unread} not scorable` : ""}` }];
  return overAll("every base choice right", parts, `no base choice could be scored (${unread} not scorable)`);
}

function bills(cases: readonly CaseResult[]): Criterion {
  const parts = cases.flatMap((c) => {
    if (!c.bill) return [];
    const { creator, engine } = c.bill;
    if (engine == null) return [{ status: "not measured" as const, text: `${c.videoId}: no engine total` }];
    return [{ status: met(Math.abs(engine - creator) <= BAR.bill * creator), text: `${c.videoId}: engine ${engine.toFixed(1)} div, creator ${creator} div` }];
  });
  return overAll(`engine total within ${pct(BAR.bill)} of the creator's bill`, parts, "no case states a total");
}

function planners(cases: readonly CaseResult[]): Criterion {
  const parts = cases.filter((c) => !c.failed).map((c) => {
    const p = c.planner;
    if (!p) return { status: "not measured" as const, text: `${c.videoId}: not simulated` };
    // a plan the simulator can't follow to an end is not one that was checked
    if ("broke" in p) return { status: "fail" as const, text: `${c.videoId}: ${p.broke}` };
    const off = (p.simulated - p.planned) / p.planned;
    // two standard errors must fit inside the limit, or the figure says nothing either way
    const sharp = 2 * p.error <= BAR.simulator * p.planned;
    const status: Status = Math.abs(off) <= BAR.simulator ? (sharp ? "pass" : "not measured") : Math.abs(p.simulated - p.planned) > BAR.simulator * p.planned + 2 * p.error ? "fail" : "not measured";
    return { status, text: `${c.videoId}: planner ${p.planned.toFixed(1)}, simulator ${p.simulated.toFixed(1)} +- ${p.error.toFixed(2)} (${(off * 100).toFixed(1)}%)` };
  });
  return overAll(`planner within ${pct(BAR.simulator)} of the simulator`, parts, "nothing was simulated");
}

export interface Bar {
  criteria: readonly Criterion[];
  /** Every criterion measured and met. */
  passed: boolean;
}

export function judgeBar(cases: readonly CaseResult[], t: Tally = tally(cases)): Bar {
  const b = baseline(t.counted);
  const beats: Criterion = { name: "beats \"always the most common action\"", status: b.engine == null || b.baseline == null ? "not measured" : met(b.engine > b.baseline), detail: `engine ${pct(b.engine)}, baseline ${pct(b.baseline)} on the decisions without base choices` };
  const broken = cases.filter((c) => c.failed);
  const scored: Criterion = { name: "every case scored", status: met(broken.length === 0), detail: broken.length === 0 ? `${cases.length} cases` : broken.map((c) => `${c.videoId}: ${c.failed}`).join("; ") };
  const criteria = [moves(cases), ...agreement(t), bases(t), bills(cases), planners(cases), beats, scored];
  return { criteria, passed: criteria.every((c) => c.status === "pass") };
}
