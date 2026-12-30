import { comboFor, type AffixSide, type CraftCatalog } from "../../../tools/craftmoves/catalog";
import { canHave, USUAL_TIER, type CraftGoalInput, type GoalOption } from "../goal";
import { template } from "../modText";
import { expertMove } from "./expertAction";
import type { CraftCase, WishedMod } from "./schema";

/**
 * The goal a case states, by the same rules for every case. Only the target block is read, never what
 * landed on an item.
 * - Every key mod is a wish. Its tier is the stated one, else the stated value, else the third best.
 * - An accepted side mod goes beside the key mods and is not needed. Where the case says how many good
 *   mods of a side finish the item, as many side mods are needed as the key mods leave missing.
 * - Where the key mods leave no slot of a side free, a side mod can only come instead of one: of the last.
 * - More key mods on a side than an item holds: as many of them as fit, no matter which.
 * What the case does not say before the craft begins makes the goal a derived one, and each such
 * point is listed.
 */

export interface CaseGoal {
  goal: CraftGoalInput;
  notes: readonly string[];
  /** Empty: the case states this goal itself, before the first currency is used. */
  derived: readonly string[];
}

/** Slots of a side without a rune, and the most there can be: Serle's Triumph opens a fourth suffix. */
const SLOTS = 3;
const MOST: Readonly<Record<AffixSide, number>> = { prefix: 3, suffix: 4 };
const NUMBERS = ["one", "two", "three", "four"];
const SIDES: readonly AffixSide[] = ["prefix", "suffix"];

function optionOf(m: WishedMod): GoalOption {
  // "+3 to Level of ..." is a name here, not a least value: which strength exists depends on the weapon
  const mod = template(m.text).replaceAll(" / ", "\n");
  if (m.minTier != null) return { mod, minTier: m.minTier };
  return m.minValue != null ? { mod, minValue: m.minValue } : { mod, minTier: USUAL_TIER };
}

const seconds = (t: string | null | undefined): number | null => {
  const at = /^(\d+):(\d+)$/.exec(t ?? "");
  return at ? Number(at[1]) * 60 + Number(at[2]) : null;
};

/** Can orbs roll it in more than one strength on this base? Then "third best" is the reader's choice. */
function hasTiers(cat: CraftCatalog, itemClass: string, base: string, m: WishedMod): boolean {
  const combo = comboFor(cat, itemClass, base);
  const wanted = template(m.text).replaceAll(" / ", "\n");
  const ids = combo && m.side ? Object.values(combo[m.side]).flatMap((tiers) => Object.keys(tiers)) : [];
  return ids.filter((id) => template(cat.mods[id]!.text) === wanted).length > 1;
}

/** Points of one wished mod the reader had to decide. */
function open(cat: CraftCatalog, c: CraftCase, base: string, m: WishedMod): string[] {
  const first = c.decisions.find((d) => ["action", "reveal"].includes(expertMove(d).kind));
  const [said, began] = [seconds(m.t), seconds(first?.t)];
  const late = said == null ? [`"${m.text}": not said when`] : began != null && said > began ? [`"${m.text}" is first recorded at ${m.t}, after the craft began`] : [];
  const tier = m.minTier == null && m.minValue == null && hasTiers(cat, c.itemClass, base, m) ? [`tier of "${m.text}" not stated, taken as third best or better`] : [];
  return [...late, ...tier];
}

/** "Finished with two good suffixes", where the case says so. */
function finishedWith(c: CraftCase, side: AffixSide): number | null {
  const said = new RegExp(`finished with (${NUMBERS.join("|")}) good ${side}(es)?\\b`, "i");
  const [word] = c.generalRules.flatMap((r) => said.exec(r.rule)?.[1]?.toLowerCase() ?? []);
  return word == null ? null : NUMBERS.indexOf(word) + 1;
}

interface Side {
  wanted: CraftGoalInput["wanted"];
  derived: string[];
  notes: string[];
}

function sideGoal(cat: CraftCatalog, c: CraftCase, base: string, side: AffixSide, keys: readonly WishedMod[], others: readonly WishedMod[]): Side {
  const fits = keys.length <= MOST[side];
  const instead = keys.length >= SLOTS && fits ? others : [];
  const wanted: CraftGoalInput["wanted"] = keys.map((m, i) => ({
    side, required: fits, label: i === keys.length - 1 && instead.length > 0 ? `${m.text} or another accepted ${side}` : m.text,
    anyOf: [m, ...(i === keys.length - 1 ? instead : [])].map(optionOf),
  }));
  const derived = keys.flatMap((m) => open(cat, c, base, m));
  if (keys.length >= SLOTS || others.length === 0) return { wanted, derived, notes: [] };
  const good = finishedWith(c, side);
  const count = Math.min(good ?? 0, SLOTS) - keys.length;
  if (count <= 0) return { wanted, derived, notes: [`accepted side ${side}es are welcome, not needed: the search does not aim for them`] };
  wanted.push({ side, required: true, count, label: `an accepted side ${side}`, anyOf: others.map(optionOf) });
  return { wanted, derived: [...derived, `${count} accepted side ${side}(es) asked for: a general rule of the case calls the item finished with ${good} good ones`], notes: [] };
}

export function caseGoal(cat: CraftCatalog, c: CraftCase, base: string, ilvl: number): CaseGoal | { why: string } {
  const notes: string[] = [];
  const item = { itemClass: c.itemClass, base };
  const known = (list: readonly WishedMod[], side: AffixSide): WishedMod[] =>
    list.filter((m) => m.side === side).filter((m) => {
      const can = canHave(cat, item, side, optionOf(m));
      if (!can) notes.push(`"${m.text}" can't be on a ${base}, left out of the goal`);
      return can;
    });
  if ((c.target?.keyMods.length ?? 0) === 0) return { why: "the case states no target mods" };
  const sides = SIDES.map((side) => sideGoal(cat, c, base, side, known(c.target?.keyMods ?? [], side), known(c.target?.acceptedSideMods ?? [], side)));
  const wanted = sides.flatMap((s) => s.wanted);
  if (wanted.length === 0) return { why: "none of the target mods can be on this base" };
  const loose = SIDES.filter((side) => wanted.some((w) => w.side === side && !w.required));
  const enough = wanted.filter((w) => w.required).length + loose.reduce((n, side) => n + MOST[side], 0);
  return { goal: { label: `what ${c.videoId} set out to make`, ...item, ilvl, wanted, enough }, notes: [...notes, ...sides.flatMap((s) => s.notes)], derived: sides.flatMap((s) => s.derived) };
}
