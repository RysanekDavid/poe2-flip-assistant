import type { DocItem, DocMod, DocStep } from "../../../../core/craft/engine/planDocument";
import { floored, type BoughtFloor } from "../boughtFloor";
import { plainName, ruleText } from "../plainNames";
import { describesItem, type ResultRow } from "../resultModel";
import { blockingSides, type Sides } from "./blockingText";

/**
 * A result in a few words: what came in, what went out and what the item then holds. A player reads
 * these next to the game, so a full sentence about the whole item is kept for when two read alike.
 */

const SHORT: ReadonlyArray<[RegExp, string]> = [
  [/^Adds /i, ""],
  [/^Flat /, "flat "],
  [/^Increased /i, ""],
  [/, (\d)/, " $1"],
  [/Physical Damage and Accuracy( Rating)?/, "phys + accuracy"],
  [/Physical Damage/, "phys"],
  [/Level of all /, ""],
  [/Critical Hit Chance/, "Crit Chance"],
  [/Critical Damage Bonus/, "Crit Damage"],
  [/, (second or third|best|other) tiers?$/, ""],
  [/, third tier or better/, ""],
  [/, tier \d or better/, ""],
];

export const shortMod = (label: string): string => SHORT.reduce((text, [from, to]) => text.replace(from, to), plainName(label));

type Floor = BoughtFloor | null | undefined;

/** The mod's short name; the bought mod carries the one number the item window shows for it. */
export const nameOf = (mod: Extract<DocMod, { kind: "mod" }>, floor?: Floor): string => shortMod(floored(mod, floor)?.label ?? mod.label);

const NO_SIDES: Sides = new Set();

/** The items a line stands for: the engine's rule for them, or that there is only the one. */
export interface Situation {
  rule: string;
  single: boolean;
}

const ONE_ITEM: Situation = { rule: "", single: true };

/** Says nothing of blocking, to see which lines only that keeps apart. */
const UNSAID: Situation = { rule: "", single: false };

/** What `blockingOf` appends, to take it off again. */
const BLOCKING_CLAUSE = / (?:blocking .+?|in the way of a wanted one)(?= \(fractured\)$|$)/;

const inTheWay = (rule: string, side: string): boolean => new RegExp(`unwanted (?:desecrated |lich )?${side}(?:es)?(?: \\([^)]*\\))? in the way of`, "i").test(rule);

/** A line is read off one item of several, so of blocking it says only what holds for all of them. */
function blockingOf(mod: Extract<DocMod, { kind: "mod" }>, clear: Sides, { rule, single }: Situation): string {
  if (mod.blocks) {
    if (single) return ` blocking ${shortMod(mod.blocks)}`;
    // which wanted mod it keeps out differs between the items, unless there is one
    return inTheWay(rule, mod.side) ? " in the way of a wanted one" : "";
  }
  return clear.has(mod.side) && (single || /no other one in the way/i.test(rule)) ? " blocking no wanted mod" : "";
}

/** A mod as a part of an item: two unwanted prefixes are the same part twice. */
function partOf(mod: DocMod, floor: Floor, clear: Sides = NO_SIDES, situation: Situation = ONE_ITEM): string {
  if (mod.kind === "mark") return `Forgemark (${mod.side})`;
  if (mod.kind === "unrevealed") return `hidden ${mod.side}`;
  // a desecrated mod takes the one desecrated slot, so losing it is a change even between unwanted mods
  // a mod only the Well of Souls offers is told apart by its name
  const sort = / lich /.test(mod.label) ? "lich " : mod.desecrated ? "desecrated " : "";
  const unwanted = `unwanted ${sort}${mod.side}${mod.wanted ? "" : blockingOf(mod, clear, situation)}`;
  const name = mod.wanted ? nameOf(mod, floor) : unwanted;
  return mod.fractured ? `${name} (fractured)` : name;
}

export interface Change {
  added: string[];
  removed: string[];
}

/** Parts of `from` that `into` does not have, each as often as it is extra. */
function extra(from: readonly string[], into: readonly string[]): string[] {
  const left = [...into];
  return from.filter((part) => {
    const at = left.indexOf(part);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
}

export function changeOf(before: DocItem, after: DocItem, floor?: Floor, clear: Sides = NO_SIDES, situation: Situation = ONE_ITEM): Change {
  const parts = (item: DocItem): string[] => item.mods.map((m) => partOf(m, floor, clear, situation));
  const [a, b] = [parts(before), parts(after)];
  const added = extra(b, a);
  // a mod that turns up in a placeholder's place says enough; a mark lost to an orb does not
  const removed = extra(a, b).filter((p) => !(added.length > 0 && /^(hidden|Forgemark) /.test(p)));
  const socketed = after.craftedLimit > before.craftedLimit ? ["Astrid's Creativity in a socket"] : [];
  return { added: [...added, ...socketed], removed };
}

const plural = (part: string, n: number): string => (n === 1 ? part : part.replace(/(prefix|suffix)/, (side) => (side === "prefix" ? "prefixes" : "suffixes")));

/**
 * An item the plan gives up on is written without the mods that no longer matter. No use takes more
 * than one mod away, so a shorter item than that says nothing about its unwanted mods.
 */
export const isCut = (step: DocStep, item: DocItem): boolean => item.mods.length < step.item.mods.length - (step.action?.kind === "annul" ? 1 : 0);

/** What the item holds, wanted mods by name and the unwanted ones counted. */
export function holds(item: DocItem, floor?: Floor, cut = false, clear: Sides = NO_SIDES, situation: Situation = ONE_ITEM): string {
  const wanted = item.mods.flatMap((m) => (m.kind === "mod" && m.wanted ? [partOf(m, floor)] : []));
  const counted = new Map<string, number>();
  for (const part of item.mods.flatMap((m) => (m.kind === "mod" && !m.wanted ? [partOf(m, floor, clear, situation)] : []))) counted.set(part, (counted.get(part) ?? 0) + 1);
  const unwanted = [...counted].sort(([a], [b]) => a.localeCompare(b)).map(([part, n]) => `${n} ${plural(part, n)}`);
  const open = item.mods.flatMap((m) => (m.kind === "mod" ? [] : [partOf(m, floor)]));
  if (cut) return wanted.join(" · ") || "no wanted mod";
  return [...(wanted.length > 0 ? wanted : ["no wanted mod"]), ...unwanted, ...open].join(" · ");
}

/** "2 × unwanted prefix" rather than the same words twice. */
export function listed(parts: readonly string[]): string {
  const counted = new Map<string, number>();
  for (const part of parts) counted.set(part, (counted.get(part) ?? 0) + 1);
  return [...counted].map(([part, n]) => (n === 1 ? part : `${n} × ${part}`)).join(", ");
}

/** The results of the shown item that lead where a line leads: real examples of that one use. */
function examplesOf(step: DocStep, row: ResultRow): DocItem[] {
  const { stepId, stop, label } = row.next;
  if (stepId === null && stop === null) return [];
  return step.outcomes.filter((o) => o.next.stepId === stepId && (stepId !== null || o.next.label === label)).map((o) => o.item);
}

/** One change for a line: alternatives of a single mod are joined with "or". */
function changeFor(step: DocStep, row: ResultRow, floor: Floor, clear: Sides, situation: Situation): Change | null {
  const known = (parts: string[], item: DocItem): string[] => (isCut(step, item) ? parts.filter((p) => !p.startsWith("unwanted ")) : parts);
  const changes = examplesOf(step, row).map((item) => {
    const { added, removed } = changeOf(step.item, item, floor, clear, situation);
    // a rune is not a mod, so the two items read alike but for the socket it fills
    if (step.action?.kind === "socket" && added.length === 0 && item.freeSockets < step.item.freeSockets) added.push("runes in the sockets");
    // where the step holds several items, what the one that went out was blocking is not known
    const gone = step.group && !describesItem(step.group.rule) ? removed.map((part) => part.replace(BLOCKING_CLAUSE, "")) : removed;
    return { added: known(added, item), removed: known(gone, item), cut: isCut(step, item) };
  });
  const [first] = changes;
  // a step told in short shows no example, and filling the sockets changes the same thing on any item
  if (!first) return step.action?.kind === "socket" ? { added: ["runes in the sockets"], removed: [] } : null;
  if (first.cut && first.added.length + first.removed.length === 0) return null;
  // null where the items differ in more than one mod: no one line is true of them all
  const either = (pick: (c: Change) => string[]): string[] | null => {
    const lists = changes.map(pick);
    if (new Set(lists.map((list) => JSON.stringify(list))).size === 1) return lists[0]!;
    return lists.every((list) => list.length === 1) ? [[...new Set(lists.flat())].join(" or ")] : null;
  };
  const [added, removed] = [either((c) => c.added), either((c) => c.removed)];
  return added && removed ? { added, removed } : null;
}

export interface Choice {
  /** Its place among the step's result lines. */
  row: number;
  chance: number;
  /** Null where the plan shows no example of this use. */
  change: Change | null;
  /** What the item then holds; null when nothing describes it. */
  now: string | null;
  /** The plan's full sentence, set where the short words would not tell the result for sure. */
  words: string | null;
  reads: ResultRow["reads"];
  next: ResultRow["next"];
}

/** What the item then holds; where one line covers several items, the part that differs is named for each. */
function nowFor(step: DocStep, row: ResultRow, floor: Floor, clear: Sides, situation: Situation): string | null {
  // a borrowed example of a step that covers several items would name mods the player may not have
  if (!row.item || (!row.exact && examplesOf(step, row).length === 0)) return null;
  const said = (item: DocItem): string => holds(item, floor, isCut(step, item), clear, situation);
  const all = [...new Set(examplesOf(step, row).map(said))].map((text) => text.split(" · "));
  if (all.length < 2) return said(row.item);
  const [first] = all;
  const shared = all.reduce((kept, parts) => extra(kept, extra(kept, parts)), first!);
  const rests = all.map((parts) => extra(parts, shared));
  // items that differ in more than one part cannot be said in one line: the plan's sentence says it
  if (!rests.every((rest) => rest.length === 1)) return null;
  const either = [...new Set(rests.flat())].join(" or ");
  return first!.map((part) => (part === rests[0]![0] ? either : part)).join(" · ");
}

/** Everything a line says, to tell whether it speaks of a blocking mod. */
export const textsOf = (choice: Choice): string[] => [...(choice.change?.added ?? []), ...(choice.change?.removed ?? []), choice.now ?? "", choice.words ?? ""];

/** A mod of a side that other lines say is blocked, with nothing said here of what it blocks. */
const UNSTATED = /unwanted (?:desecrated |lich )?(prefix|suffix)(?![a-z]*(?: \([^)]*\))? (?:blocking|in the way))/g;

const leavesUnsaid = (choice: Choice, sides: Sides): boolean => [...(choice.change?.added ?? []), choice.now ?? ""].some((text) => [...text.matchAll(UNSTATED)].some((m) => sides.has(m[1]!)));

const shown = (choice: Choice): string => JSON.stringify([choice.change, choice.now]);

function linesOf(step: DocStep, rows: readonly ResultRow[], floor: Floor, clear: Sides, situationOf: (row: ResultRow) => Situation): Choice[] {
  return rows.map((row, i): Choice => {
    const situation = situationOf(row);
    return { row: i, chance: row.chance, change: changeFor(step, row, floor, clear, situation), now: nowFor(step, row, floor, clear, situation), words: null, reads: row.reads, next: row.next };
  });
}

/** Lines that read alike, or that only an unsaid blocking keeps apart, get the plan's full sentence. */
function toldWith(step: DocStep, rows: readonly ResultRow[], floor: Floor, clear: Sides): Choice[] {
  const list = linesOf(step, rows, floor, clear, (row) => ({ rule: row.when, single: row.single }));
  const bare = linesOf(step, rows, floor, NO_SIDES, () => UNSAID).map(shown);
  const mixedUp = (c: Choice, i: number): boolean =>
    list.some((other, k) => k !== i && (shown(other) === shown(c) || (bare[k] === bare[i] && (leavesUnsaid(c, clear) || leavesUnsaid(other, clear)))));
  // nothing tells what came of it, its examples differ too much for one line, or the item is written short
  const blind = (c: Choice): boolean =>
    c.now === null ? c.change === null || examplesOf(step, rows[c.row]!).length > 1 : c.change === null && isCut(step, rows[c.row]!.item!);
  return list.map((c, i) => (blind(c) || mixedUp(c, i) ? { ...c, words: rows[i]!.words || null } : c));
}

export function choicesOf(step: DocStep, rows: readonly ResultRow[], floor?: Floor): Choice[] {
  const told = toldWith(step, rows, floor, NO_SIDES);
  const sides = blockingSides([...told.flatMap(textsOf), ...rows.map((r) => r.words)]);
  return sides.size > 0 ? toldWith(step, rows, floor, sides) : told;
}

export const ruleOf = (step: DocStep): string | null => (step.group ? ruleText(step.group.rule) : null);
