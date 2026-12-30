import type { CompiledTarget, Write } from "../compile";
import type { Graph } from "../graph";
import { ANCIENT_FLOOR, FRACTURE_MIN_MODS, GNAWED_MAX_ILVL, LICH_MIN_ILVL, MARK_ITEMS } from "../ruleOptions";
import type { Solution } from "../solve";
import { allSlots, isDesecrated, isLocked, isMark, isUnrevealed, openOn, slotInfo, stateKey } from "../state";
import type { AffixSide, EngineState } from "../types";

/**
 * Would the game allow this move on this item? Asked of every move the engine puts forward, from the
 * move's id and the item alone: nothing here calls the engine's action generators, so a move they
 * make by mistake is caught.
 */

interface Ask {
  t: CompiledTarget;
  s: EngineState;
  kind: string;
  /** The id after its kind, split at "+". */
  parts: readonly string[];
  tail: string;
}

const SIDES: readonly AffixSide[] = ["prefix", "suffix"];
const FLOOR: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  transmute: { base: 0, greater: 44, perfect: 70 }, augment: { base: 0, greater: 44, perfect: 70 },
  regal: { base: 0, greater: 35, perfect: 50 }, exalt: { base: 0, greater: 35, perfect: 50 }, chaos: { base: 0, greater: 35, perfect: 50 },
};

const named = (a: Ask): AffixSide | null => (a.parts.includes("sinistral") ? "prefix" : a.parts.includes("dextral") ? "suffix" : null);
const loose = (s: EngineState, side?: AffixSide | null): readonly string[] => (side ? [side] : SIDES).flatMap((x) => s[x].tokens.filter((t) => !isLocked(t)));
const room = (s: EngineState, side?: AffixSide | null): number => (side ? [side] : SIDES).reduce((n, x) => n + openOn(s, x), 0);
const count = (s: EngineState, test: (token: string) => boolean): number => allSlots(s).filter(test).length;
const needs = (a: Ask, rarity: EngineState["rarity"]): string | null => (a.s.rarity === rarity ? null : `needs a ${rarity === "N" ? "white" : rarity === "M" ? "magic" : "rare"} item`);

function orb(a: Ask): string | null {
  const floor = FLOOR[a.kind]![a.parts[0]!];
  if (floor == null) return "unknown grade";
  if (a.t.spec.ilvl < floor) return `item level ${a.t.spec.ilvl} is below the orb's minimum modifier level ${floor}`;
  const wanted = a.parts.includes("two") ? 2 : 1;
  if (a.kind === "transmute") return needs(a, "N");
  if (a.kind === "augment") return needs(a, "M") ?? (room(a.s) > 0 ? null : "no open slot");
  if (a.kind === "regal") return needs(a, "M");
  if (a.kind === "exalt") return needs(a, "R") ?? (room(a.s, named(a)) >= wanted ? null : `no ${wanted} open slot(s)${named(a) ? ` on the ${named(a)} side` : ""}`);
  return needs(a, "R") ?? (loose(a.s, named(a)).length > 0 ? null : "nothing to remove");
}

function annul(a: Ask): string | null {
  if (a.s.rarity === "N") return "a white item has nothing to annul";
  if (a.parts[0] === "light") return count(a.s, (x) => isDesecrated(x) && !isLocked(x)) > 0 ? null : "no desecrated modifier";
  return loose(a.s, named(a)).length > 0 ? null : "nothing to remove";
}

/** Groups every modifier a slot could be: two slots conflict for certain only if all of those share one. */
function takenFor(t: CompiledTarget, s: EngineState, w: Write): boolean {
  return allSlots(s).some((token) => {
    const i = slotInfo(token);
    if (i.kind !== "mod") return false;
    const groups = i.crafted
      ? t.writes.filter((x) => x.classId === i.classId).map((x) => x.groups)
      : t.families.filter((f) => f.tiers.some((x) => x.classId === i.classId)).map((f) => f.groups);
    return groups.length > 0 && groups.every((g) => g.some((x) => w.groups.includes(x)));
  });
}

function written(a: Ask): string | null {
  const w = a.t.writes.find((x) => x.itemId === a.parts[0]);
  if (!w) return "no such essence or alloy for this item level";
  if (count(a.s, (x) => { const i = slotInfo(x); return i.kind === "mod" && i.crafted; }) >= a.s.craftedCap) return "the item holds no further crafted modifier";
  if (takenFor(a.t, a.s, w)) return "its modifier group is already on the item";
  if (a.kind === "essence") return needs(a, "M");
  if (a.s.rarity !== "R") return needs(a, "R");
  const own = openOn(a.s, w.side) === 0;
  if (own && named(a) && named(a) !== w.side) return "the omen names a side that can't make room for it";
  return !own && room(a.s, w.side) > 0 && named(a) == null ? null : loose(a.s, named(a) ?? (own ? w.side : null)).length > 0 ? null : "nothing to remove";
}

function bone(a: Ask): string | null {
  const [tier = ""] = a.parts;
  const { ilvl } = a.t.spec;
  if (a.s.rarity !== "R") return needs(a, "R");
  if (count(a.s, isDesecrated) > 0) return "the item already holds a desecrated modifier";
  if (tier === "a" && ilvl < ANCIENT_FLOOR) return "item level too low for an Ancient Jawbone";
  if (tier === "g" && ilvl > GNAWED_MAX_ILVL) return "item level too high for a Gnawed Jawbone";
  if (a.parts.some((p) => ["amanamu", "kurgal", "ulaman"].includes(p)) && (tier === "g" || ilvl < LICH_MIN_ILVL)) return "no lich modifier can appear";
  const full = room(a.s) === 0;
  const side = named(a);
  return (full ? loose(a.s, side).length > 0 : room(a.s, side) > 0) ? null : "the bone has no slot to take";
}

function mark(a: Ask): string | null {
  const [floor, side, ...token] = a.tail.split(".");
  const item = MARK_ITEMS.find((m) => m.floor === Number(floor));
  const target = token.join(".");
  if (!item) return "no such iron";
  if (a.s.rarity !== "R") return needs(a, "R");
  if (a.t.spec.ilvl < item.minIlvl || a.t.spec.ilvl > item.maxIlvl) return `item level out of range for ${item.label}`;
  if (count(a.s, isLocked) > 0) return "a fractured item takes no mark";
  if ((side !== "prefix" && side !== "suffix") || !a.s[side].tokens.includes(target)) return "no such modifier to mark";
  const i = slotInfo(target);
  return i.kind !== "mod" || i.crafted || i.locked ? "that slot can't be marked" : null;
}

function other(a: Ask): string | null {
  switch (a.kind) {
    case "reveal": return count(a.s, isUnrevealed) > 0 ? null : "nothing to reveal";
    case "fracture": return needs(a, "R") ?? (count(a.s, (x) => isLocked(x) || isMark(x)) > 0 ? "a fractured or marked modifier is on the item" : count(a.s, (x) => !isDesecrated(x)) < FRACTURE_MIN_MODS ? "too few modifiers" : null);
    case "reforge": return count(a.s, isMark) === 0 ? "no mark to reforge" : count(a.s, isLocked) > 0 ? "a fractured modifier is on the item" : null;
    case "socket": return needs(a, "R") ?? (a.s.sockets < 1 ? "no free socket" : a.tail === "astrid" && a.s.craftedCap > 1 ? "Astrid's Creativity is already in" : a.tail === "serle" && a.s.maxSuffix > 3 ? "Serle's Triumph is already in" : null);
    default: return `unknown action ${a.kind}`;
  }
}

/** Why the game would refuse the move; null when it would not. */
export function refusalOf(t: CompiledTarget, s: EngineState, actionId: string): string | null {
  const [kind = "", ...rest] = actionId.split(".");
  const tail = rest.join(".");
  const a: Ask = { t, s, kind, tail, parts: tail.split("+") };
  if (kind === "transmute" || kind === "augment" || kind === "regal" || kind === "exalt" || kind === "chaos") return orb(a);
  if (kind === "annul") return annul(a);
  if (kind === "essence" || kind === "write") return written(a);
  if (kind === "bone") return bone(a);
  return kind === "mark" ? mark(a) : other(a);
}

const EXITS: ReadonlySet<string> = new Set(["sell", "stop", "use", "new-base", "buy", "known"]);

/** A way out is always allowed; anything else is a move in the game. */
export const illegalChoice = (t: CompiledTarget, s: EngineState, id: string): string | null => (EXITS.has(id) ? null : refusalOf(t, s, id === "reveal+reroll" ? "reveal" : id));

export interface PlanCheck {
  /** Moves the plan makes anywhere in its graph. */
  checked: number;
  /** One line per move and reason, with the first item it was found on. */
  illegal: readonly string[];
}

/** Every move of a solved plan, not only those a decision or a simulation happens to reach. */
export function checkPlan(t: CompiledTarget, graph: Graph, sol: Solution): PlanCheck {
  const found = new Map<string, string>();
  let checked = 0;
  for (let i = 0; i < sol.policy.length; i++) {
    const a = sol.policy[i]!;
    if (a < 0) continue;
    checked++;
    const id = graph.edges[i]![a]!.action.id;
    const why = refusalOf(t, graph.states[i]!, id);
    const key = `${id.split(".").slice(0, 2).join(".")}: ${why}`;
    if (why && !found.has(key)) found.set(key, `the plan makes ${id}, which the game refuses (${why}), first on ${stateKey(graph.states[i]!)}`);
  }
  return { checked, illegal: [...found.values()] };
}
