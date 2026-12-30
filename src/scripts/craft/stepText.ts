import { isWanted, type CompiledTarget, type ModClass } from "../../core/craft/engine/compile";
import type { ItemView } from "../../core/craft/engine/simulator/run";
import { slotInfo } from "../../core/craft/engine/state";
import type { AffixSide } from "../../core/tools/craftmoves/catalog";

/**
 * Reads the sentences of a plan document the way a player does, item in hand: is this one about my item?
 * Written against the text alone, so that wording which misleads a player misleads this reader too.
 */

/** One mod as its holder would name it. */
export interface HeldMod {
  side: AffixSide;
  name: string;
  /** What the goal calls it, where that is another word than the mod's own. */
  wish: string | null;
  wanted: boolean;
  /** The craft is built around it. */
  key: boolean;
  /** The wanted mod it keeps out, while that one is missing. */
  inTheWay: boolean;
  /** "crafted, desecrated" as the texts write it; empty for an ordinary mod. */
  flags: string;
  /** Somebody may pay for it. */
  pays: boolean;
}

export interface HeldItem {
  rarity: "N" | "M" | "R";
  mods: readonly HeldMod[];
  /** Marks, unrevealed mods and runes in sockets, as the texts name them. */
  work: readonly string[];
  sockets: number;
  /** The whole item in one line. */
  line: string;
}

const LICH: Readonly<Record<string, string>> = { amanamu: "Amanamu", kurgal: "Kurgal", ulaman: "Ulaman" };
const RARITY = { N: "white", M: "magic", R: "rare" } as const;
const socketText = (n: number): string => (n === 0 ? "no free socket" : n === 1 ? "one free socket" : `${n} free sockets`);

/** What a player calls a mod that is offered or on the item. */
export const nameOf = (t: CompiledTarget, c: ModClass): string =>
  isWanted(c) ? c.label : `unwanted ${c.lich ? "lich " : ""}${c.side}${c.blocks ? ` that blocks "${t.classes.get(c.blocks)!.label}"` : ""}`;

/** The one-line text names a mod in the way with an article, and every other one as it is called. */
const lineName = (m: HeldMod): string => `${m.name.includes(" that blocks ") ? m.name.replace(/^unwanted /, "a ") : m.name}${m.flags ? ` [${m.flags}]` : ""}`;

export function heldItem(t: CompiledTarget, v: ItemView): HeldItem {
  const slots = (["prefix", "suffix"] as const).flatMap((side) => v[side].map((token) => ({ side, i: slotInfo(token) })));
  const present = new Set(slots.flatMap(({ i }) => (i.kind === "mod" ? [i.classId] : [])));
  const parts: string[] = [];
  const work: string[] = [];
  const mods: HeldMod[] = [];
  for (const { side, i } of slots) {
    if (i.kind === "mark") {
      work.push(`a ${side} marked for the Reforging Bench (level ${i.floor}+)`);
      parts.push(`Forgemark (level ${i.floor}+)`);
    } else if (i.kind === "unrevealed") {
      work.push(`an unrevealed ${side}${i.lich ? ` of ${LICH[i.lich]}` : ""}`);
      parts.push(`unrevealed mod${i.lich ? ` (${LICH[i.lich]})` : ""}`);
    } else {
      const c = t.classes.get(i.classId)!;
      const flags = [i.crafted ? "crafted" : "", i.desecrated ? "desecrated" : "", i.locked ? "fractured" : ""].filter(Boolean).join(", ");
      const mod = { side, name: nameOf(t, c), wish: c.spec?.wish ?? null, wanted: isWanted(c), key: c.role === "key", inTheWay: c.blocks != null && !present.has(c.blocks), flags, pays: !t.inert.has(i.classId) };
      mods.push(mod);
      parts.push(lineName(mod));
    }
  }
  const runes = [...(v.craftedCap > 1 ? ["Astrid's Creativity"] : []), ...(v.maxSuffix > 3 ? ["Serle's Triumph"] : [])];
  work.push(...runes.map((r) => `${r} in a socket`), ...(runes.length > 0 ? [socketText(v.sockets)] : []));
  const line = [`${RARITY[v.rarity]}: ${parts.length > 0 ? parts.sort().join(" + ") : "no mods"}`, ...runes.map((r) => `${r} socketed`), ...(v.rarity === "R" ? [socketText(v.sockets)] : [])].join("; ");
  return { rarity: v.rarity, mods, work, sockets: v.sockets, line };
}

const RANGE = /^(\d+)-(\d+)% (.+)$/;

/** Is the mod on the item the one the text names? "flat Fire Damage" also means its best tier, "110-179%" a 120% one. */
function isCalled({ name, wish }: HeldMod, text: string): boolean {
  if (name === text || wish === text || name.startsWith(`${text}, `)) return true;
  const [wide, own] = [RANGE.exec(text), RANGE.exec(name)];
  return wide != null && own != null && wide[3] === own[3] && Number(wide[1]) <= Number(own[1]) && Number(own[2]) <= Number(wide[2]);
}

interface Named {
  /** Any of these names will do. */
  names: readonly string[];
  count: number;
  flags: string;
}

const COUNT: Readonly<Record<string, number>> = { no: 0, one: 1, two: 2, three: 3 };

/** Names can hold the word they are listed with, so every run of neighbours may be one. */
const listed = (text: string, by: string): string[] => text.split(by).flatMap((_, from, all) => all.slice(from).map((__, n) => all.slice(from, from + n + 1).join(by)));

function namedOf(part: string): Named {
  const [, text, flags = ""] = /^(.*?)(?: \[([a-z, ]+)\])?$/.exec(part)!;
  const several = /^(two|three|\d+) of \(([^()]*)\)$/.exec(text!);
  if (several) return { names: listed(several[2]!, ", "), count: COUNT[several[1]!] ?? Number(several[1]), flags };
  const either = /^\(([^()]*)\)$/.exec(text!);
  if (either) return { names: listed(either[1]!, " or "), count: 1, flags };
  const times = /^(\d+)x (.*)$/.exec(text!);
  return times ? { names: [times[2]!], count: Number(times[1]), flags } : { names: [text!], count: 1, flags };
}

const NO_OTHER = { flags: "no other mod crafted, desecrated or fractured", inTheWay: "no other one in the way" } as const;

/** Does every mod go with one of the names and every name with its count? `strict`: a flag the text leaves out isn't there. */
function fits(mods: readonly HeldMod[], named: readonly Named[], strict: boolean): boolean {
  if (mods.length !== named.reduce((n, x) => n + x.count, 0)) return false;
  const [first, ...rest] = mods;
  if (!first) return true;
  return named.some((x, k) => x.count > 0 && ((x.flags === "" && !strict) || x.flags === first.flags) && x.names.some((n) => isCalled(first, n)) && fits(rest, named.map((y, j) => (j === k ? { ...y, count: y.count - 1 } : y)), strict));
}

/** Names hold an "and" of their own, so every way to cut the list is tried. */
function wantedFits(mods: readonly HeldMod[], text: string, strict: boolean): boolean {
  const words = text.split(" and ");
  const cut = (from: number, named: readonly Named[]): boolean => {
    if (from === words.length) return fits(mods, named, strict);
    return words.slice(from).some((_, n) => cut(from + n + 1, [...named, namedOf(words.slice(from, from + n + 1).join(" and "))]));
  };
  return cut(0, []);
}

const UNWANTED = /^(one|two|three|\d+) unwanted (prefix|suffix)(?:es)?(?: \[([a-z, ]+)\])?( in the way of (?:a wanted one|wanted ones))?$/;

function unwantedFits(mods: readonly HeldMod[], text: string, strict: { flags: boolean; inTheWay: boolean }): boolean {
  if (text === "no unwanted mod") return mods.length === 0;
  const left = [...mods];
  const parts = text.split(" and ").map((part) => UNWANTED.exec(part));
  if (parts.includes(null)) throw new Error(`document player: can't read "${text}"`);
  // the closest descriptions take their mods first
  for (const m of parts.sort((a, b) => Number(b![3] != null) + Number(b![4] != null) - Number(a![3] != null) - Number(a![4] != null))) {
    for (let n = COUNT[m![1]!] ?? Number(m![1]); n > 0; n--) {
      const at = left.findIndex((x) => x.side === m![2] && (m![3] == null ? !strict.flags || x.flags === "" : x.flags === m![3]) && (m![4] == null ? !strict.inTheWay || !x.inTheWay : x.inTheWay));
      if (at < 0) return false;
      left.splice(at, 1);
    }
  }
  return left.length === 0;
}

const LOST = "Rare without any mod the craft is built around";

function lostFits(item: HeldItem, text: string): boolean {
  const paid = [...new Set(item.mods.filter((m) => m.pays).map((m) => lineName({ ...m, flags: "" }).replace(/^unwanted /, "an unwanted ")))].sort();
  if (text === "") return true;
  if (text === " and without another a buyer pays for") return paid.length === 0;
  return text === `, but with ${paid.join(" and ")}`;
}

const sameLine = (a: string, b: string): boolean => {
  const sorted = (x: string): string => x.replace(/^(\w+: )([^;]*)/, (_, r: string, mods: string) => `${r}${mods.split(" + ").sort().join(" + ")}`);
  return sorted(a) === sorted(b);
};

/** Is this sentence true of the item? */
export function isAbout(text: string, item: HeldItem): boolean {
  if (/^(white|magic|rare): /.test(text)) return sameLine(text.replace("; the Reforging Bench was used on it", ""), item.line);
  const built = item.rarity !== "R" || item.mods.some((m) => m.key);
  if (text.startsWith(LOST)) return !built && lostFits(item, text.slice(LOST.length));
  if (!built) return false;
  const [head, ...rest] = text.split("; ");
  const said = /^(White item|Magic item|Rare)(?: with (.*))?$/.exec(head!);
  if (!said) throw new Error(`document player: can't read "${text}"`);
  if ({ N: "White item", M: "Magic item", R: "Rare" }[item.rarity] !== said[1]) return false;
  const unwanted = rest.filter((x) => / unwanted /.test(x));
  const strict = { flags: rest.includes(NO_OTHER.flags), inTheWay: rest.includes(NO_OTHER.inTheWay) };
  const work = rest.filter((x) => !unwanted.includes(x) && x !== NO_OTHER.flags && x !== NO_OTHER.inTheWay);
  if ([...work].sort().join() !== [...item.work].sort().join()) return false;
  if (item.rarity === "N") return true;
  const wanted = item.mods.filter((m) => m.wanted);
  const names = /^exactly these wanted mods: (.*)$/.exec(said[2]!);
  if (!(names ? wantedFits(wanted, names[1]!, strict.flags) : wanted.length === 0)) return false;
  return unwanted.every((x) => unwantedFits(item.mods.filter((m) => !m.wanted), x, strict));
}
