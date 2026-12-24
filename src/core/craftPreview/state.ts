import type { PreviewLine, PreviewOps, PreviewStep, RecipePreview } from "./schema";

/** The item between two guide steps, still in catalog references — resolve.ts turns it into text. */

export interface StateLine {
  line: PreviewLine;
  fractured: boolean;
}

export interface ItemState {
  rarity: "Normal" | "Magic" | "Rare";
  lines: StateLine[];
  quality: number;
  catalyst: string | null;
  sockets: number;
  augments: string[];
  corrupted: boolean;
  sanctified: boolean;
}

const stateLine = (line: PreviewLine): StateLine => ({ line, fractured: "origin" in line && line.origin === "fractured" });

export function startState(preview: RecipePreview): ItemState {
  return {
    rarity: preview.start.rarity,
    lines: preview.start.lines.map(stateLine),
    quality: preview.start.quality ?? 0,
    catalyst: null,
    sockets: preview.start.sockets ?? 0,
    augments: [],
    corrupted: false,
    sanctified: false,
  };
}

function editLines(state: ItemState, ops: PreviewOps, where: string): StateLine[] {
  const gone = new Set(ops.remove ?? []);
  const present = new Set(state.lines.map((l) => l.line.id));
  // a delta naming a line that is not there is a data bug — never silently skip it
  for (const id of gone) {
    if (!present.has(id)) throw new Error(`${where}: no line "${id}" on the item`);
  }
  const kept = state.lines.filter((l) => !gone.has(l.line.id));
  const next = [...kept, ...(ops.add ?? []).map(stateLine)];
  const ids = next.map((l) => l.line.id);
  if (new Set(ids).size !== ids.length) throw new Error(`${where}: duplicate line id on the item (${ids.join(", ")})`);
  if (ops.fracture === undefined) return next;
  if (!ids.includes(ops.fracture)) throw new Error(`${where}: cannot fracture "${ops.fracture}" — not on the item`);
  return next.map((l) => (l.line.id === ops.fracture ? { ...l, fractured: true } : l));
}

export function applyOps(state: ItemState, ops: PreviewOps, where: string): ItemState {
  return {
    rarity: ops.rarity ?? state.rarity,
    lines: editLines(state, ops, where),
    quality: ops.quality ?? state.quality,
    catalyst: ops.catalyst ?? (ops.quality === 0 ? null : state.catalyst),
    sockets: ops.sockets ?? state.sockets,
    augments: ops.augments ?? state.augments,
    corrupted: state.corrupted || ops.corrupt === true,
    sanctified: state.sanctified || ops.sanctify === true,
  };
}

/** A later step on a missed item: what it would remove or lock may not be there, so only what is. */
function carryOps(state: ItemState, ops: PreviewOps, where: string): ItemState {
  const present = new Set(state.lines.map((l) => l.line.id));
  const remove = (ops.remove ?? []).filter((id) => present.has(id));
  const add = (ops.add ?? []).filter((l) => !present.has(l.id) || remove.includes(l.id));
  const fracture = ops.fracture !== undefined && (present.has(ops.fracture) || add.some((l) => l.id === ops.fracture)) ? ops.fracture : undefined;
  return applyOps(state, { ...ops, remove, add, fracture }, where);
}

export type StepKind = "main" | "afterMiss" | "optional";

export interface ChainStep {
  step: number;
  kind: StepKind;
  before: ItemState;
  after: ItemState;
  miss: ItemState | null;
  /** The missed item carried through every later step ("continue anyway"); empty without a miss. */
  missPath: { step: number; state: ItemState }[];
}

export interface StateChain {
  start: ItemState;
  finished: ItemState;
  steps: ChainStep[];
}

const kindOf = (s: PreviewStep): StepKind => (s.afterMiss ? "afterMiss" : s.optional ? "optional" : "main");

function missPath(preview: RecipePreview, from: number, miss: ItemState, key: string): ChainStep["missPath"] {
  let carried = miss;
  return preview.steps.slice(from + 1).flatMap((s, k) => {
    // the remedy for this very miss applies as written; another miss's remedy or a gamble does not
    const remedy = s.afterMiss === true && k === 0;
    if (!remedy && kindOf(s) !== "main") return [];
    const where = `${key} step ${s.step} after the miss`;
    carried = remedy ? applyOps(carried, s, where) : carryOps(carried, s, where);
    return [{ step: s.step, state: carried }];
  });
}

/** Where a remedy step starts: the missed item of the guide step right before it. */
function missBefore(previous: ChainStep | undefined, step: number, where: string): ItemState {
  if (!previous?.miss || previous.step !== step - 1) throw new Error(`${where}: afterMiss needs a miss on the step right before`);
  return previous.miss;
}

/** Replays every delta in order; misses, remedies and optional gambles fork off the main line. */
export function stateChain(preview: RecipePreview, key: string): StateChain {
  const start = startState(preview);
  let current = start;
  const steps: ChainStep[] = [];
  preview.steps.forEach((s, i) => {
    const where = `${key} step ${s.step}`;
    const kind = kindOf(s);
    const before = kind === "afterMiss" ? missBefore(steps.at(-1), s.step, where) : current;
    const after = applyOps(before, s, where);
    const miss = s.miss ? applyOps(before, s.miss, `${where} miss`) : null;
    steps.push({ step: s.step, kind, before, after, miss, missPath: miss ? missPath(preview, i, miss, key) : [] });
    if (kind === "main") current = after;
  });
  return { start, finished: current, steps };
}
