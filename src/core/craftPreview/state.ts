import type { PreviewLine, PreviewOps, RecipePreview } from "./schema";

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
  scaled: string[];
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
    scaled: [],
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
  for (const id of [...gone, ...(ops.scaled ?? [])]) {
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
    scaled: [...state.scaled, ...(ops.scaled ?? [])],
    sockets: ops.sockets ?? state.sockets,
    augments: ops.augments ?? state.augments,
    corrupted: state.corrupted || ops.corrupt === true,
    sanctified: state.sanctified || ops.sanctify === true,
  };
}

export interface StateChain {
  start: ItemState;
  steps: { step: number; before: ItemState; after: ItemState; miss: ItemState | null }[];
}

/** Replays every delta in order; a miss branch forks from the item as it was BEFORE that step. */
export function stateChain(preview: RecipePreview, key: string): StateChain {
  const start = startState(preview);
  let current = start;
  const steps = preview.steps.map((s) => {
    const where = `${key} step ${s.step}`;
    const before = current;
    current = applyOps(before, s, where);
    return { step: s.step, before, after: current, miss: s.miss ? applyOps(before, s.miss, `${where} miss`) : null };
  });
  return { start, steps };
}
