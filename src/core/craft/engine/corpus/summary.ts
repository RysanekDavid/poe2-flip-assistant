import { div } from "../report";
import { baseline, judgeBar, share, tally, type CaseResult, type Counted, type Tally } from "./bar";
import { NOISE_DIV, PRICE_UNCERTAINTY, TIE_CAP_DIV, TIE_SHARE } from "./rules";
import type { Row } from "./row";

/** A score as text. Nothing is worked out here that decides anything. */

const VERDICT = { agree: "agrees", differ: "DIFFERS", forced: "forced", unscorable: "not scorable" } as const;
const verdictText = (r: Row): string => (r.verdict.kind === "agree" ? (r.verdict.how === "tie" ? "agrees (tie)" : "agrees") : `${VERDICT[r.verdict.kind]}: ${r.verdict.why}`);

function amounts(r: Row): string {
  if (!r.compared) return "";
  const { engine, expert, gap } = r.compared;
  const [a, b] = r.by === "sale" ? ["worth: engine's move", "expert's"] : ["to finish: engine's move", "expert's"];
  return ` | ${a} ${div(engine)}, ${b} ${div(expert)}, gap ${div(Math.abs(gap))}${gap > 0 ? " against the expert" : gap < 0 ? " for the expert" : ""}`;
}

export function rowText(r: Row): string {
  const how = r.by === "sale" ? " [sale prices]" : r.by === "base" ? " [base]" : "";
  return [
    `  ${r.n}.${how} ${verdictText(r)}${amounts(r)}`,
    ...(r.illegal ? [`        ILLEGAL ENGINE MOVE: ${r.illegal}`] : []),
    ...(r.item ? [`        item: ${r.item}`] : []),
    `        expert: ${r.expert.text.slice(0, 120)}${r.expert.id ? ` [${r.expert.id}]` : ""}${r.engine ? `  engine: [${r.engine.id}] ${r.engine.label}` : ""}`,
    ...(r.verdict.kind === "differ" && r.expert.reason ? [`        his reason: ${r.expert.reason}`] : []),
    ...(r.notes.length > 0 ? [`        note: ${r.notes.join("; ")}`] : []),
    ...(r.stated.length > 0 || r.assumed.length > 0 ? [`        ${r.stated.length > 0 ? `prices of the case: ${r.stated.join(", ")}` : "prices: today's"}${r.assumed.length > 0 ? `; read: ${r.assumed.join("; ")}` : ""}`] : []),
  ].join("\n");
}

const nameOf = (x: Counted): string => `${x.videoId} #${x.row.n}`;

function illegalLines(cases: readonly CaseResult[]): string[] {
  const all = cases.flatMap((c) => [
    ...c.rows.flatMap((r) => (r.illegal ? [`  ${c.videoId} #${r.n}: ${r.engine?.id} on "${r.item}": ${r.illegal}`] : [])),
    ...c.plan.illegal.map((x) => `  ${c.videoId}: ${x}`),
  ]);
  return all.length === 0 ? ["ILLEGAL ENGINE MOVES: none"] : [`ILLEGAL ENGINE MOVES (${all.length}):`, ...all];
}

/** Every counted difference, the ones the engine claims to win in their own column. */
function differences(t: Tally): string[] {
  const all = t.counted.filter((x) => x.row.verdict.kind === "differ");
  const column = (x: Counted, wins: boolean): string => {
    const gap = x.row.compared?.gap;
    return gap == null || (wins ? gap <= 0 : gap >= 0) ? "-" : div(Math.abs(gap));
  };
  return [
    `DIFFERENCES (${all.length}); "engine claims" is the engine's own reckoning and proves nothing:`,
    "  decision | engine's move | expert's move | expert cheaper by | engine claims to win by | expert's reason",
    ...all.map((x) => `  ${nameOf(x)} | ${x.row.engine?.id ?? "-"} | ${x.row.expert.id ?? "-"} | ${column(x, false)} | ${column(x, true)} | ${x.row.expert.reason ?? "-"}`),
  ];
}

function cheaper(cases: readonly CaseResult[]): string[] {
  const all = cases.flatMap((c) => c.rows.filter((r) => (r.compared?.gap ?? 0) < -NOISE_DIV).map((r) => `  ${c.videoId} #${r.n}: ${r.expert.id} beats ${r.engine?.id} by ${div(-r.compared!.gap)} (${r.verdict.kind})`));
  return all.length === 0 ? ["EXPERT CHEAPER: none"] : [`EXPERT CHEAPER (${all.length}, ties included):`, ...all];
}

const listed = (title: string, list: readonly Counted[], text: (x: Counted) => string): string[] => [`${title} (${list.length}):`, ...list.map((x) => `  ${nameOf(x)}: ${text(x)}`)];
const whyOf = ({ row }: Counted): string => ("why" in row.verdict ? row.verdict.why : "");

function split(t: Tally, cases: readonly CaseResult[]): string[] {
  const pct = (list: readonly Counted[]): string => `${list.filter((x) => x.row.verdict.kind === "agree").length} of ${list.length}${list.length > 0 ? ` (${Math.round(share(list)! * 100)}%)` : ""}`;
  const b = baseline(t.counted);
  return [
    `Goal stated by the case before the craft: ${pct(t.counted.filter((x) => !x.derived))} agree`,
    `Goal derived by the reader: ${pct(t.counted.filter((x) => x.derived))} agree`,
    ...cases.filter((c) => c.derived.length > 0).map((c) => `  ${c.videoId} derived because: ${c.derived.join("; ")}`),
    `Most common expert action by stage: ${[...b.common].map(([k, v]) => `${k} ${v}`).join(", ")}`,
  ];
}

export function summaryText(cases: readonly CaseResult[], skipped: readonly string[]): string {
  const t = tally(cases);
  const bar = judgeBar(cases, t);
  return [
    "", "=".repeat(100), ...illegalLines(cases), "",
    `Cases scored: ${cases.length} (${cases.map((c) => c.videoId).join(", ")})`,
    `Decisions: ${cases.reduce((n, c) => n + c.rows.length, 0)} read, ${t.counted.length} counted, ${t.duplicates.length} repeats, ${t.forced.length} forced, ${t.unscorable.length} not scorable`,
    `Files skipped (${skipped.length}):`, ...skipped.map((s) => `  ${s}`), "",
    `A tie is within ${TIE_SHARE * 100}% of the smaller amount and at most ${TIE_CAP_DIV} div. Exchange prices are one number each; they are taken to be off by up to ${PRICE_UNCERTAINTY * 100}% when a note says a gap could close.`, "",
    ...split(t, cases), "",
    ...differences(t), "", ...cheaper(cases), "",
    ...listed("FORCED, not counted", t.forced, whyOf), "",
    ...listed("REPEATS of a counted item and choice", t.duplicates, (x) => `${x.row.expert.id} on the same item`), "",
    ...listed("NOT SCORABLE", t.unscorable, (x) => `${whyOf(x)}${x.row.engine ? ` | engine would: ${x.row.engine.label}` : " | engine: no choice"}`), "",
    "ACCEPTANCE BAR:", ...bar.criteria.map((c) => `  ${c.status.toUpperCase().padEnd(12)} ${c.name}: ${c.detail}`),
    bar.passed ? "RESULT: PASSED" : "RESULT: NOT PASSED",
  ].join("\n");
}
