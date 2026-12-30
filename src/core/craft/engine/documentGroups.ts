import type { Chain } from "./chain";
import { isWanted, type CompiledTarget, type ModClass } from "./compile";
import { worthCrafting } from "./graph";
import type { Route } from "./plan";
import { describeItem, runesIn, socketsText, unwantedText } from "./report";
import { optionOrder } from "./solve";
import { SIDES, slotInfo } from "./state";
import type { TargetSpec } from "./target";
import type { EngineState } from "./types";

/**
 * Puts the items a plan can meet into steps a player can follow. One plan can meet thousands of items
 * that differ in mods nobody cares about. Items share a step when one sentence about what is on them
 * settles the choice: the sentence is tried in the coarsest words first, and it only becomes a step's
 * rule when the plan does the same with EVERY item it is true of.
 */

export interface ItemGroup {
  /** True of these items, and of no item the plan treats differently; null when even the full description is not enough. */
  rule: string | null;
  states: readonly number[];
}

export interface Groups {
  groups: readonly ItemGroup[];
  /** Position in `groups` by state; only for items the plan can meet. */
  groupOf: ReadonlyMap<number, number>;
}

const COUNT = ["no", "one", "two", "three"] as const;
const RARITY = { N: "White item", M: "Magic item", R: "Rare" } as const;

/** Wanted classes that every result treats alike share a kind: "two of the three elements" is one situation. */
export function kindsOfWanted(spec: TargetSpec): ReadonlyMap<string, readonly string[]> {
  const written = (swap: (id: string) => string): string => spec.results.map((r) => `${r.rarity}${r.grade}${r.full}${r.acceptable}:${r.needs.map((n) => `${n.count}*${n.anyOf.map(swap).sort().join("/")}`).sort().join("+")}`).sort().join("|");
  const plain = written((id) => id);
  const alike = (a: string, b: string): boolean => written((id) => (id === a ? b : id === b ? a : id)) === plain;
  const kinds: string[][] = [];
  for (const c of spec.classes) {
    const kind = kinds.find((k) => spec.classes.find((x) => x.id === k[0])!.side === c.side && k.every((id) => alike(id, c.id)));
    if (kind) kind.push(c.id);
    else kinds.push([c.id]);
  }
  return new Map(kinds.flatMap((k) => k.map((id) => [id, k] as const)));
}

interface Words {
  target: CompiledTarget;
  kinds: ReadonlyMap<string, readonly string[]>;
}

const counted = (list: readonly string[]): Array<[string, number]> => [...list.reduce((n, x) => n.set(x, (n.get(x) ?? 0) + 1), new Map<string, number>())].sort(([a], [b]) => (a < b ? -1 : 1));

interface NamedMod {
  side: (typeof SIDES)[number];
  classId: string;
  label: string;
  wanted: boolean;
  /** "crafted, fractured"; empty for an ordinary mod. */
  flags: string;
  /** Unwanted, and keeps a wanted one out, which matters only while that one is missing. */
  inTheWay: boolean;
}

function modsOf({ target }: Words, s: EngineState): NamedMod[] {
  const present = new Set(SIDES.flatMap((side) => s[side].tokens.flatMap((token) => {
    const i = slotInfo(token);
    return i.kind === "mod" ? [i.classId] : [];
  })));
  return SIDES.flatMap((side) => s[side].tokens.flatMap((token) => {
    const i = slotInfo(token);
    if (i.kind !== "mod") return [];
    const c = target.classes.get(i.classId)!;
    const flags = [i.crafted ? "crafted" : "", i.desecrated ? "desecrated" : "", i.locked ? "fractured" : ""].filter(Boolean).join(", ");
    return [{ side, classId: i.classId, label: c.label, wanted: isWanted(c), flags, inTheWay: c.blocks != null && !present.has(c.blocks) }];
  }));
}

/** Marks and unrevealed mods, the runes crafting uses and the sockets they leave: always named, they decide what is legal. */
function openWork(s: EngineState): string[] {
  const hidden = SIDES.flatMap((side) => s[side].tokens.flatMap((token) => {
    const i = slotInfo(token);
    return i.kind === "mark" ? [`a ${side} marked for the Reforging Bench (level ${i.floor}+)`] : i.kind === "unrevealed" ? [`an unrevealed ${side}${i.lich ? ` of ${i.lich[0]!.toUpperCase()}${i.lich.slice(1)}` : ""}`] : [];
  }));
  const runes = runesIn(s);
  return [...hidden, ...runes.map((r) => `${r} in a socket`), ...(runes.length > 0 ? [socketsText(s)] : [])];
}

const wantedText = (names: readonly string[]): string => (names.length === 0 ? "no wanted mod" : `exactly these wanted mods: ${names.join(" and ")}`);

const RANGE = /^(\d+)-(\d+)% (.+)$/;

/** Several bands of one mod read as that mod: "110-179% Physical Damage", or "flat Physical Damage" for its best and its other tiers. */
export function bandsMerged(names: readonly string[]): string[] {
  const byMod = new Map<string, string[]>();
  for (const name of names) {
    const mod = RANGE.exec(name)?.[3] ?? name.split(", ")[0]!;
    byMod.set(mod, [...(byMod.get(mod) ?? []), name]);
  }
  return [...byMod].map(([mod, list]) => {
    if (list.length === 1) return list[0]!;
    const ranges = list.flatMap((name) => RANGE.exec(name)?.slice(1, 3).map(Number) ?? []);
    return ranges.length === 0 ? mod : `${Math.min(...ranges)}-${Math.max(...ranges)}% ${mod}`;
  });
}

/** "two of (flat Cold Damage, flat Fire Damage, flat Lightning Damage)" */
function kindText({ target, kinds }: Words, classId: string, n: number): string {
  const names = bandsMerged([...new Set((kinds.get(classId) ?? [classId]).map((id) => target.classes.get(id)!).map((c) => c.spec?.wish ?? c.label))]);
  if (n > 1) return `${COUNT[n] ?? n} of (${names.join(", ")})`;
  return names.length === 1 ? names[0]! : `(${names.join(" or ")})`;
}

function byKind(w: Words, s: EngineState, flags: boolean): string {
  const first = (id: string): string => w.kinds.get(id)?.[0] ?? id;
  const kinds = counted(modsOf(w, s).filter((m) => m.wanted).map((m) => `${first(m.classId)}|${flags ? m.flags : ""}`));
  return wantedText(kinds.map(([k, n]) => {
    const [id, flag] = k.split("|") as [string, string];
    return `${kindText(w, id, n)}${flag ? ` [${flag}]` : ""}`;
  }));
}

const byName = (w: Words, s: EngineState, flags: boolean): string =>
  wantedText(counted(modsOf(w, s).filter((m) => m.wanted).map((m) => (flags && m.flags ? `${m.label} [${m.flags}]` : m.label))).map(([k, n]) => (n === 1 ? k : `${n}x ${k}`)));

type Unwanted = "count" | "flags" | "blockers";

function unwanted(w: Words, s: EngineState, say: Unwanted): string {
  const list = counted(modsOf(w, s).filter((m) => !m.wanted).map((m) => `${m.side}${say !== "count" && m.flags ? ` [${m.flags}]` : ""}${say === "blockers" && m.inTheWay ? " in the way of a wanted one" : ""}`));
  return list.length === 0 ? "no unwanted mod" : list.map(([k, n]) => `${COUNT[n] ?? n} unwanted ${n > 1 ? k.replace(/^(prefix|suffix)/, "$1es").replace("a wanted one", "wanted ones") : k}`).join(" and ");
}

const sentence = (s: EngineState, first: string, rest: readonly string[]): string => (s.rarity === "N" ? [RARITY.N, ...openWork(s)].join("; ") : `${RARITY[s.rarity]} with ${[first, ...rest, ...openWork(s)].join("; ")}`);

/** As the item's own line calls it: a class label holds the modifier level, which no player can see. */
const plainName = (c: ModClass, label: string): string => (c.role === "neutral" ? `an ${unwantedText(c)}` : label);

/**
 * Rares without any key mod: given up, whatever else is on them, and kept as one item for all that are
 * worth the same. So their words may only name what all of those share: the mods a buyer pays for.
 */
function lostText(w: Words, s: EngineState, named: boolean): string {
  const paid = named ? modsOf(w, s).filter((m) => !w.target.inert.has(m.classId)).map(({ classId, label }) => plainName(w.target.classes.get(classId)!, label)) : [];
  return `Rare without any mod the craft is built around${paid.length > 0 ? `, but with ${[...new Set(paid)].sort().join(" and ")}` : named ? " and without another a buyer pays for" : ""}`;
}

interface Wording {
  say: (w: Words, s: EngineState) => string;
  /** How it calls a wanted mod, and what it tells of the marks on every mod: only then can leaving one out mislead. */
  tells?: { by: "kind" | "name"; ways: boolean };
}

type Tells = NonNullable<Wording["tells"]>;

/** The mods counted, nothing said about any of them. */
const COUNTED: Wording = { say: (w, s) => sentence(s, byKind(w, s, false), [unwanted(w, s, "count")]) };

/** From the coarsest words to the full description of the item. */
const WORDINGS: readonly Wording[] = [
  { say: (w, s) => sentence(s, byKind(w, s, false), []) },
  { say: (w, s) => sentence(s, byName(w, s, false), []) },
  COUNTED,
  ...(["kind", "name"] as const).flatMap((by) => [false, true].map((ways): Wording => ({ tells: { by, ways }, say: (w, s) => sentence(s, (by === "kind" ? byKind : byName)(w, s, true), [unwanted(w, s, ways ? "blockers" : "flags")]) }))),
  { say: (w, s) => `${describeItem(w.target, s)}${s.reforged ? "; the Reforging Bench was used on it" : ""}` },
];

const NO_OTHER = { flags: "; no other mod crafted, desecrated or fractured", inTheWay: "; no other one in the way" } as const;

/** Is what a sentence says of `told` also true of `held`, which may have marks the sentence is silent about? */
function readsLike(w: Words, told: readonly NamedMod[], held: readonly NamedMod[], tells: Tells): boolean {
  const [first, ...rest] = told;
  if (!first) return held.length === 0;
  const kind = (m: NamedMod): string => (!m.wanted ? m.side : tells.by === "name" ? m.label : w.kinds.get(m.classId)?.[0] ?? m.classId);
  return held.some((m, k) => m.wanted === first.wanted && kind(m) === kind(first) && (first.flags === "" || first.flags === m.flags) && (!tells.ways || !first.inTheWay || m.inTheWay) && readsLike(w, rest, held.filter((_, j) => j !== k), tells));
}

const marksOf = (mods: readonly NamedMod[]): string => mods.map((m) => `${m.wanted ? "" : m.side}${m.flags}`).sort().join();

/** What a sentence has to add so that it isn't true of `others`, the items of other steps. */
function silenceBroken(w: Words, tells: Tells, s: EngineState, others: readonly EngineState[]): string {
  const told = modsOf(w, s);
  const misled = others.map((o) => modsOf(w, o)).filter((held) => readsLike(w, told, held, tells));
  const marked = misled.filter((held) => marksOf(held) !== marksOf(told));
  return `${marked.length > 0 ? NO_OTHER.flags : ""}${misled.length > marked.length ? NO_OTHER.inTheWay : ""}`;
}

/** What goes into an item before it is sold or kept, so that items finished in different ways don't share a step. */
export type SaleKey = (state: number) => string;

/** What the plan does with an item, in full: at a reveal that includes what to take before what. */
function choiceKey({ world: { graph }, solution }: Route, s: number, saleKey: SaleKey): string {
  const at = solution.policy[s]!;
  if (at < 0) return `${solution.exits[s]!.kind} ${saleKey(s)}`;
  const e = graph.edges[s]![at]!;
  if (!e.masks) return e.action.id;
  const { order, kept } = optionOrder(e, solution.value, solution.rate);
  const own = new Set(SIDES.flatMap((side) => graph.states[s]![side].tokens));
  const added = (to: number): string => SIDES.flatMap((side) => graph.states[to]![side].tokens.filter((t) => !own.has(t))).join() || "one more of the same";
  return `${e.action.id}: ${order.map((i, n) => `${added(e.next[i]!)}${n < kept ? "" : " reroll"}`).join(" > ")}`;
}

function push(map: Map<string, number[]>, key: string, s: number): void {
  const list = map.get(key);
  if (list) list.push(s);
  else map.set(key, [s]);
}

export function groupItems(route: Route, chain: Chain, saleKey: SaleKey = () => ""): Groups {
  const { graph, ctx } = route.world;
  const { target } = ctx;
  const words: Words = { target, kinds: kindsOfWanted(target.spec) };
  const met = [...chain.groups.order];
  const choice = new Map(met.map((s) => [s, choiceKey(route, s, saleKey)]));
  const groups: ItemGroup[] = [];
  let open = met;
  const counts = new Map<string, number[]>();
  for (const s of met) if (worthCrafting(ctx, graph.states[s]!)) push(counts, COUNTED.say(words, graph.states[s]!), s);
  const added = ({ tells }: Wording, own: ReadonlySet<number>): string => {
    const state = graph.states[[...own][0]!]!;
    if (!tells || !worthCrafting(ctx, state)) return "";
    return silenceBroken(words, tells, state, counts.get(COUNTED.say(words, state))!.filter((o) => !own.has(o)).map((o) => graph.states[o]!));
  };
  for (const [n, wording] of WORDINGS.entries()) {
    // asked of every item, settled ones too: a rule that is true of one of them must hold for it
    const said = new Map<string, number[]>();
    for (const s of met) {
      const state = graph.states[s]!;
      push(said, worthCrafting(ctx, state) ? wording.say(words, state) : lostText(words, state, n > 0), s);
    }
    const left = new Set(open);
    for (const [rule, states] of said) {
      // nor may it be true of an item that has its step already: the player would look there for his next one
      if (states.some((s) => !left.has(s) || choice.get(s) !== choice.get(states[0]!))) continue;
      groups.push({ rule: `${rule}${added(wording, new Set(states))}`, states });
      states.forEach((s) => left.delete(s));
    }
    open = open.filter((s) => left.has(s));
  }
  groups.push(...open.map((s) => ({ rule: null, states: [s] })));
  return { groups, groupOf: new Map(groups.flatMap((g, n) => g.states.map((s) => [s, n] as const))) };
}
