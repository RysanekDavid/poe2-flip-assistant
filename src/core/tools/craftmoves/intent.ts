import type { BlockedMoveView, ItemStateView, PricedMoveView } from "../../../lib/tools/craftMovesContract";
import { moveEffect, type Adds, type MoveEffect, type Side } from "./intentEffects";

/**
 * "My item, what now?": the already computed legal moves, filtered and ordered by what the player
 * tapped (fill this open slot, or change this mod). Pure and client-safe; no odds, only which mods
 * a move can hit.
 */

export type { Side };
export type Intent = { kind: "fill"; side: Side } | { kind: "change"; key: string };

/** One modifier line of the pasted item: matched affixes first, then the unreadable lines. */
export interface ModLine {
  key: string;
  text: string;
  side: Side | null;
  level: number | null;
  kind: "explicit" | "crafted" | "fractured" | "desecrated";
  /** Locked in place, whatever the kind: no removal or reroll reaches it. */
  fractured: boolean;
  unrevealed: boolean;
  /** Text the catalog does not know for this base. */
  unmatched: boolean;
}

export function modLines(state: ItemStateView): ModLine[] {
  const affixes = state.affixes.map(
    (a, i): ModLine => ({
      key: `a${i}`,
      text: a.lines.join(" / "),
      side: a.side,
      level: a.level,
      kind: a.kind,
      fractured: a.fractured,
      unrevealed: a.unrevealed,
      unmatched: a.family == null && a.modId == null && !a.unrevealed,
    }),
  );
  const unread = state.unmatched.map((text, i): ModLine => ({ key: `u${i}`, text, side: null, level: null, kind: "explicit", fractured: false, unrevealed: false, unmatched: true }));
  return [...affixes, ...unread];
}

/** Why a line cannot be tapped, or null when it can. `locked` is the whole item's lock. */
export function lineBlockReason(line: ModLine, locked: string | null): string | null {
  if (locked) return locked;
  if (line.fractured) return "fractured — locked in place; no currency can remove or change it";
  if (line.unmatched) return "not recognised in the mod catalog — which mod it is can't be told, so no move is matched to it";
  return null;
}

export type OptionGroup = "add" | "frees" | "replace" | "reroll" | "rebuild";

export interface IntentOption {
  move: PricedMoveView;
  group: OptionGroup;
  /** Other lines the same click can hit (or reroll). */
  atRisk: ModLine[];
  /** Of those, the ones the player marked "keep". */
  keptAtRisk: number;
  /** One line on how sure the side or the target is; null when nothing needs saying. */
  note: string | null;
}

export interface IntentResult {
  options: IntentOption[];
  /** Rules that would serve the intent but are refused, with the engine's own reason. */
  blocked: BlockedMoveView[];
}

const other = (side: Side): Side => (side === "prefix" ? "suffix" : "prefix");
const openOn = (state: ItemStateView, side: Side): number | null => (side === "prefix" ? state.openPrefixes : state.openSuffixes);

/** Adds a mod without taking one first (a bone takes one only when there is no room). */
function adder(effect: MoveEffect, side: Side): Adds | null {
  const a = effect.adds;
  if (!a || (effect.removes != null && effect.removes !== "when-full")) return null;
  return a.side === "open" || a.side === "chosen" || a.side === side ? a : null;
}

function fillNote(state: ItemStateView, a: Adds, side: Side): { sure: boolean; note: string } {
  const turnsRare = a.toRare ? "turns the item rare · " : "";
  if (a.side === side) return { sure: true, note: `${turnsRare}lands on this side` };
  if (a.side === "chosen") return { sure: false, note: `${turnsRare}pick one whose mod is a ${side}` };
  const free = openOn(state, other(side));
  // fewer free slots across than mods added, so at least one has to land here
  if (a.capForces && !a.toRare && free != null && free < a.count) {
    return { sure: true, note: free === 0 ? "only this side has room" : "at least one must land on this side" };
  }
  if (a.toRare) return { sure: false, note: `${turnsRare}may land on either side` };
  return { sure: false, note: a.capForces ? `may land on a ${other(side)} instead` : "the side is not controlled — it may not land here" };
}

/** Which lines a removal can take. Unreadable and side-less lines count on either side. */
function removalPool(state: ItemStateView, effect: MoveEffect, lines: readonly ModLine[]): { pool: ModLine[]; note: string | null } {
  const free = lines.filter((l) => !l.fractured);
  const onSide = free.filter((l) => effect.side == null || l.side == null || l.side === effect.side);
  switch (effect.removes) {
    case null:
      return { pool: [], note: null };
    case "all":
      return { pool: [...lines], note: "replaces every mod on the item" };
    case "random":
      return { pool: onSide, note: null };
    case "desecrated":
      return { pool: free.filter((l) => l.kind === "desecrated"), note: null };
    case "when-full":
      // the KB documents a removal on a FULL item only, not on a full side with the other one open
      return { pool: state.openTotal === 0 ? onSide : [], note: "the item is full, so the bone removes a mod first" };
    case "lowest-level":
      return lowestLevel(onSide);
  }
}

/** Whittling (KB §4): an unrevealed mod goes first; otherwise only the lowest level — or a level
 *  we cannot read — is a candidate. */
function lowestLevel(pool: ModLine[]): { pool: ModLine[]; note: string | null } {
  const hidden = pool.filter((l) => l.unrevealed);
  if (hidden.length > 0) return { pool: hidden, note: "an unrevealed mod is whittled first" };
  const levels = pool.flatMap((l) => (l.level == null ? [] : [l.level]));
  const min = Math.min(...levels);
  const candidates = pool.filter((l) => l.level == null || l.level === min);
  const unread = pool.some((l) => l.level == null);
  return { pool: candidates, note: unread ? "a modifier level is unreadable — check the hover preview" : "lowest modifier level we can read" };
}

interface ChangeContext {
  state: ItemStateView;
  lines: readonly ModLine[];
  target: ModLine;
  kept: ReadonlySet<string>;
}

function changeOption(ctx: ChangeContext, move: PricedMoveView): IntentOption | null {
  const { state, lines, target, kept } = ctx;
  const effect = moveEffect(move.id);
  const make = (group: OptionGroup, atRisk: ModLine[], note: string | null): IntentOption => ({
    move,
    group,
    atRisk,
    keptAtRisk: atRisk.filter((l) => kept.has(l.key)).length,
    note,
  });
  if (effect.rerolls === "reveal") return target.unrevealed ? make("reroll", [], "rerolls the three reveal options once") : null;
  if (effect.rerolls === "values") {
    if (target.unrevealed) return null;
    const others = lines.filter((l) => l.key !== target.key && !l.fractured && !l.unrevealed);
    return make("reroll", others, "new numbers, same mods and tiers");
  }
  const { pool, note } = removalPool(state, effect, lines);
  if (!pool.some((l) => l.key === target.key)) return null;
  const group = effect.removes === "all" ? "rebuild" : effect.adds ? "replace" : "frees";
  return make(group, pool.filter((l) => l.key !== target.key), note);
}

export const GROUP_ORDER: Readonly<Record<OptionGroup, number>> = { add: 0, frees: 0, replace: 1, reroll: 2, rebuild: 3 };
const cost = (m: PricedMoveView): number => m.totalDiv ?? Number.POSITIVE_INFINITY;
const byCost = (a: PricedMoveView, b: PricedMoveView): number =>
  (cost(a) === cost(b) ? 0 : cost(a) - cost(b)) || a.id.localeCompare(b.id);

function fillOptions(state: ItemStateView, moves: readonly PricedMoveView[], side: Side): IntentOption[] {
  const found = moves.flatMap((move) => {
    const a = adder(moveEffect(move.id), side);
    if (!a) return [];
    const { sure, note } = fillNote(state, a, side);
    return [{ sure, option: { move, group: "add" as const, atRisk: [], keptAtRisk: 0, note } }];
  });
  // sure sides first, then moves backed by the verified KB, then the cheapest
  found.sort(
    (a, b) => Number(b.sure) - Number(a.sure) || Number(b.option.move.verified) - Number(a.option.move.verified) || byCost(a.option.move, b.option.move),
  );
  return found.map((f) => f.option);
}

function changeOptions(ctx: ChangeContext, moves: readonly PricedMoveView[]): IntentOption[] {
  const found = moves.flatMap((move) => changeOption(ctx, move) ?? []);
  return found.sort(
    (a, b) =>
      GROUP_ORDER[a.group] - GROUP_ORDER[b.group] ||
      a.keptAtRisk - b.keptAtRisk ||
      a.atRisk.length - b.atRisk.length ||
      Number(b.move.verified) - Number(a.move.verified) ||
      byCost(a.move, b.move),
  );
}

/** Whether a refused rule is about this intent at all, so its reason is worth showing. */
function concerns(state: ItemStateView, target: ModLine | null, intent: Intent, id: string): boolean {
  const effect = moveEffect(id);
  if (intent.kind === "fill") return adder(effect, intent.side) != null;
  if (!target) return false;
  if (effect.rerolls) return effect.rerolls === "reveal" ? target.unrevealed : !target.unrevealed;
  if (effect.removes == null) return false;
  if (effect.removes === "desecrated") return target.kind === "desecrated";
  if (effect.removes === "when-full") return state.openTotal === 0 && (effect.side == null || effect.side === target.side);
  return effect.side == null || target.side == null || effect.side === target.side;
}

export interface IntentInput {
  state: ItemStateView;
  moves: readonly PricedMoveView[];
  blocked: readonly BlockedMoveView[];
  intent: Intent;
  kept: ReadonlySet<string>;
}

export function intentMoves({ state, moves, blocked, intent, kept }: IntentInput): IntentResult {
  const lines = modLines(state);
  const target = intent.kind === "change" ? (lines.find((l) => l.key === intent.key) ?? null) : null;
  if (intent.kind === "change" && !target) throw new Error(`no modifier line "${intent.key}" on this item`);
  const options = intent.kind === "fill" ? fillOptions(state, moves, intent.side) : changeOptions({ state, lines, target: target!, kept }, moves);
  return { options, blocked: blocked.filter((b) => concerns(state, target, intent, b.id)) };
}
