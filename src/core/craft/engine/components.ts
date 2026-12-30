/**
 * Groups of states that can reach each other when every state follows one fixed choice, found with
 * Tarjan's algorithm. A group comes out after every group it leads to, so values can be worked out
 * group by group with everything they depend on already settled.
 */
export interface Components {
  /** All states, group after group. */
  order: Int32Array;
  /** Where each group ends in `order`. */
  ends: readonly number[];
}

export function componentsOf(n: number, childrenOf: (s: number) => ArrayLike<number>, roots?: readonly number[]): Components {
  const [index, low, order] = [new Int32Array(n), new Int32Array(n), new Int32Array(n)];
  const open = new Uint8Array(n);
  const [stack, path, at]: [number[], number[], number[]] = [[], [], []];
  const ends: number[] = [];
  let [count, placed] = [0, 0];
  const enter = (s: number): void => {
    index[s] = low[s] = ++count;
    open[s] = 1;
    stack.push(s);
    path.push(s);
    at.push(0);
  };
  const leave = (s: number): void => {
    path.pop();
    at.pop();
    const parent = path[path.length - 1];
    if (parent !== undefined) low[parent] = Math.min(low[parent]!, low[s]!);
    if (low[s] !== index[s]) return;
    for (let t = -1; t !== s; ) {
      t = stack.pop()!;
      open[t] = 0;
      order[placed++] = t;
    }
    ends.push(placed);
  };
  const visit = (root: number): void => {
    if (index[root] !== 0) return;
    enter(root);
    while (path.length > 0) {
      const s = path[path.length - 1]!;
      const children = childrenOf(s);
      const k = at[at.length - 1]!++;
      if (k >= children.length) leave(s);
      else if (index[children[k]!] === 0) enter(children[k]!);
      else if (open[children[k]!]) low[s] = Math.min(low[s]!, index[children[k]!]!);
    }
  };
  if (roots) roots.forEach(visit);
  else for (let s = 0; s < n; s++) visit(s);
  return { order: order.subarray(0, placed), ends };
}

const MAX_SWEEPS = 1_000_000;
/** Movement of this share of the values is rounding: no further sweep makes them any better. */
const ROUNDING = 1e-14;
/**
 * Sweeps looked at together. Short loops move in turns, so one sweep against the next says little
 * about the pace; over six, turns of two, three and six even out.
 */
const WINDOW = 6;
/** No leap goes further than this many windows at once. */
const MAX_LEAP = 1e6;

/**
 * Repeats `next` inside each group until no value moves by more than `tolerance`. Groups that loop
 * for long close in on their answer by a steady factor, so every few sweeps the rest of the way is
 * added at once; the sweeps after it correct what the leap got wrong, and a leap that made things
 * worse doubles the wait for the next.
 */
export function settle({ order, ends }: Components, value: Float64Array, next: (s: number) => number, tolerance: number): void {
  let from = 0;
  for (const end of ends) {
    // a group of one is settled at once: an action's own share of staying is already divided out
    if (end - from === 1) value[order[from]!] = next(order[from]!);
    else settleGroup(order.subarray(from, end), value, next, tolerance);
    from = end;
  }
}

function settleGroup(group: Int32Array, value: Float64Array, next: (s: number) => number, tolerance: number): void {
  const from = Float64Array.from(group, (s) => value[s]!);
  let [before, last] = [0, 0];
  let [rest, wait, leapt] = [1, 1, Infinity];
  for (let window = 1; window * WINDOW <= MAX_SWEEPS; window++) {
    for (let sweep = 0; sweep < WINDOW; sweep++) if (settledBy(group, value, next)) return;
    let [moved, sum, size] = [0, 0, 0];
    for (let k = 0; k < group.length; k++) {
      const by = Math.abs(value[group[k]!]! - from[k]!);
      sum += by;
      moved = Math.max(moved, by);
      size = Math.max(size, Math.abs(value[group[k]!]!));
    }
    const factor = before > 0 ? sum / before : 0;
    // what is still to come, not only what just moved, must be small: a value that is off by more than
    // the solver acts on can make it close a loop nothing ever leaves
    if (moved <= Math.max(tolerance * (1 - factor), ROUNDING * size)) return;
    // a leap is only safe once the factor itself has stopped changing
    const isSteady = factor > 0.1 && Math.abs(factor - last) < 0.01 * (1 - factor) && factor / (1 - factor) < MAX_LEAP;
    const leap = isSteady && --rest <= 0;
    if (leap) {
      wait = sum > leapt ? wait * 2 : 1;
      [rest, leapt] = [wait, sum];
    }
    for (let k = 0; k < group.length; k++) {
      const s = group[k]!;
      if (leap) value[s]! += ((value[s]! - from[k]!) * factor) / (1 - factor);
      from[k] = value[s]!;
    }
    [before, last] = leap ? [0, 0] : [sum, factor];
  }
  throw new Error("craft engine: a plan's totals do not settle; it may loop forever");
}

/** One sweep; true when it changed nothing at all. */
function settledBy(group: Int32Array, value: Float64Array, next: (s: number) => number): boolean {
  let same = true;
  for (let k = 0; k < group.length; k++) {
    const s = group[k]!;
    const now = next(s);
    if (now !== value[s]) same = false;
    value[s] = now;
  }
  return same;
}
