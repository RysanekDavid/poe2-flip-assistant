import type { DocItem, DocStep, PlanDocument } from "../../../core/craft/engine/planDocument";
import { floored, type BoughtFloor } from "./boughtFloor";
import { missingNext } from "./figures";
import { plainName } from "./plainNames";

/** The order the steps are read in, what counts as rare, and what each result leads to. */

export type DocPlan = NonNullable<PlanDocument["plan"]>;
export type DocOutcome = DocStep["outcomes"][number];
export type Stop = NonNullable<DocStep["stop"]>;

/** Steps fewer tries than this come past are folded away. */
export const RARE_STEP_BELOW = 0.1;
export const RARE_RESULT_BELOW = 0.05;

export const STOP_TEXT: Record<Stop, string> = {
  sell: "Sell it now",
  drop: "Drop it",
  use: "Keep it, it is good enough",
  "new-base": "Take a new base",
  "buy-finished": "Stop and buy it finished",
};

type Mode = PlanDocument["mode"];

/** A goal plan never counts on selling, so its restart does not ask for a sale. */
export const stopText = (stop: Stop, mode: Mode): string => (stop === "new-base" && mode === "sell" ? "Sell it, take a new base" : STOP_TEXT[stop]);

export interface NumberedStep {
  n: number;
  step: DocStep;
}

export interface StepList {
  /** The route followed while the likely rolls go well, first step to stop. */
  route: NumberedStep[];
  /** Other situations that come up often enough to show. */
  branches: NumberedStep[];
  rare: NumberedStep[];
  numberOf: ReadonlyMap<string, number>;
}

const wantedIn = (item: DocItem): number => item.mods.filter((m) => m.kind === "unrevealed" || (m.kind === "mod" && m.wanted)).length;

/** A result this likely can be what the route counts on; a jackpot cannot. */
const LIKELY = 0.2;

/** Starting over, or a result the document has no step for, gives the route nowhere to go. */
const goesOn = ({ next }: DocOutcome): boolean => (next.stepId !== null || next.stop !== null) && next.stop !== "new-base" && next.stop !== "drop";

/** The result the route goes on with and "after" opens on: the best of the likely ones that go on. */
export function hopedOutcome(step: DocStep): number {
  const open = step.outcomes.some(goesOn) ? goesOn : (): boolean => true;
  const likely = step.outcomes.some((o) => open(o) && o.chance >= LIKELY);
  let best = -1;
  step.outcomes.forEach((o, i) => {
    if (!open(o) || (likely && o.chance < LIKELY)) return;
    const top = step.outcomes[best];
    const gain = top ? wantedIn(o.item) - wantedIn(top.item) : 1;
    if (gain > 0 || (gain === 0 && o.chance > top!.chance)) best = i;
  });
  return Math.max(0, best);
}

/** A result rarer than this is luck, not a route; and where most results have no step, it has no way on. */
const ROUTE_FLOOR = 0.1;
const MOSTLY_MISSING = 0.5;

/** What "after" opens on: the hoped result, unless that is luck; then the likeliest one. */
export function shownOutcome(step: DocStep): number {
  const hoped = hopedOutcome(step);
  return (step.outcomes[hoped]?.chance ?? 0) >= ROUTE_FLOOR ? hoped : 0;
}

function routeNext(step: DocStep): string | null {
  const hoped = step.outcomes[hopedOutcome(step)];
  if (!hoped || hoped.chance < ROUTE_FLOOR || (missingNext(step)?.share ?? 0) >= MOSTLY_MISSING) return null;
  return hoped.next.stepId;
}

function routeOf(plan: DocPlan): DocStep[] {
  const byId = new Map(plan.steps.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const route: DocStep[] = [];
  // a repeating step would otherwise walk in circles
  for (let at = plan.steps[0]; at && !seen.has(at.id); ) {
    seen.add(at.id);
    route.push(at);
    const next = routeNext(at);
    at = next ? byId.get(next) : undefined;
  }
  return route;
}

/** Numbered in reading order, so the route a player follows is 1, 2, 3. */
export function stepList(plan: DocPlan): StepList {
  const route = routeOf(plan);
  const onRoute = new Set(route.map((s) => s.id));
  const others = plan.steps.filter((s) => !onRoute.has(s.id));
  // a step many dropped bases pass is common even if few sold or finished ones do
  const often = (s: DocStep): number => Math.max(s.reached, s.reachedPerBase ?? 0);
  const branches = others.filter((s) => often(s) >= RARE_STEP_BELOW);
  const rare = others.filter((s) => often(s) < RARE_STEP_BELOW);
  const numberOf = new Map([...route, ...branches, ...rare].map((s, i) => [s.id, i + 1]));
  const numbered = (s: DocStep): NumberedStep => ({ n: numberOf.get(s.id)!, step: s });
  return { route: route.map(numbered), branches: branches.map(numbered), rare: rare.map(numbered), numberOf };
}

export interface Next {
  /** A few words. */
  text: string;
  /** The step to jump to; null when the path ends or has no step of its own. */
  stepNo: number | null;
  stop: Stop | null;
}

export function nextOf(outcome: Pick<DocOutcome, "next">, numberOf: ReadonlyMap<string, number>, mode: Mode): Next {
  const { stepId, label, stop } = outcome.next;
  const stepNo = stepId === null ? null : (numberOf.get(stepId) ?? null);
  return { text: stop ? stopText(stop, mode) : label, stepNo, stop };
}

/** What a step is called: what you use, or the stop it is. */
export const stepTitle = (step: DocStep, mode: Mode): string => (step.action ? step.action.label : stopText(step.stop ?? "sell", mode));

const SHORT: ReadonlyArray<[RegExp, string]> = [
  [/,.*$/, ""],
  [/Physical Damage and Accuracy/, "phys"],
  [/Physical Damage/, "phys"],
  [/Level of all /, ""],
];

const shortName = (label: string): string => SHORT.reduce((text, [from, to]) => text.replace(from, to), label);

/** The item of a step in a few words, to tell steps with the same currency apart. */
export function itemSummary(item: DocItem, floor: BoughtFloor | null = null): string {
  const named = item.mods.flatMap((m) => {
    if (m.kind === "mark") return ["a mark"];
    if (m.kind === "unrevealed") return ["a hidden mod"];
    return m.wanted ? [shortName(plainName(floored(m, floor)?.label ?? m.label))] : [];
  });
  const other = item.mods.filter((m) => m.kind === "mod" && !m.wanted).length;
  return [...named, ...(other > 0 ? [`${other} unwanted`] : [])].join(" · ") || "no mods";
}
