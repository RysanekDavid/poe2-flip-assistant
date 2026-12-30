import type { AffixSide } from "../../../tools/craftmoves/catalog";
import { template } from "../modText";
import type { BoneTier, Lich } from "../types";
import type { CaseDecision, CraftCase } from "./schema";

/** What happened to the item before a decision and still shows on it. A white or magic item is a new craft. */

const LICH_OF: ReadonlyArray<[RegExp, Lich]> = [[/liege/i, "amanamu"], [/blackblooded/i, "kurgal"], [/sovereign/i, "ulaman"]];
export const lichIn = (omens: readonly string[]): Lich | null => LICH_OF.find(([re]) => omens.some((o) => /^omen/i.test(o) && re.test(o)))?.[1] ?? null;
export const boneIn = (materials: readonly string[]): BoneTier | null => {
  const bone = materials.find((m) => /jawbone/i.test(m));
  return bone == null ? null : /ancient/i.test(bone) ? "a" : /gnawed/i.test(bone) ? "g" : "p";
};
export const isReveal = (d: CaseDecision): boolean => /^reveal|reject a low/i.test(d.action.do);

/** A desecrated modifier the item was given and, as far as the case shows, still carries. */
export interface Buried {
  bone: BoneTier;
  lich: Lich | null;
  side: AffixSide | null;
  revealed: boolean;
  /** A random removal came after it: it may be gone. */
  maybeGone: boolean;
}

export interface History {
  /** The last bone used, for an unrevealed mod the case lists itself. */
  bone: BoneTier;
  lich: Lich | null;
  astrid: boolean;
  /** Serle's Triumph: a fourth suffix. */
  serle: boolean;
  /** Tiers the case named earlier, by mod text. */
  tiers: ReadonlyMap<string, number>;
  buried: Buried | null;
  /** Most mods the item can carry by now; null when the case does not show how it became rare. */
  bound: number | null;
  /** Sides the last magic item showed a mod on. */
  magicSides: readonly AffixSide[];
}

const sideNamed = (d: CaseDecision): AffixSide | null => (d.action.omens.some((o) => /sinistral necromancy/i.test(o)) ? "prefix" : d.action.omens.some((o) => /dextral necromancy/i.test(o)) ? "suffix" : d.action.side);
const usesLight = (d: CaseDecision): boolean => d.action.omens.some((o) => /omen of light/i.test(o));
const removesAtRandom = (d: CaseDecision): boolean => d.action.materials.some((m) => (/annul/i.test(m) && !usesLight(d)) || /chaos|perfect essence|alloy/i.test(m));

/** One decision's effect on the desecrated modifier: Omen of Light first, then a new bone, then a reveal. */
function after(was: Buried | null, d: CaseDecision): Buried | null {
  let now = usesLight(d) ? null : was && removesAtRandom(d) ? { ...was, maybeGone: true } : was;
  const bone = boneIn(d.action.materials);
  if (bone) now = { bone, lich: lichIn(d.action.omens), side: sideNamed(d), revealed: false, maybeGone: false };
  return now && /\breveal\b/i.test(d.action.do) ? { ...now, revealed: true } : now;
}

/** Mods a decision can have added to the item. An upper limit: a repeated or skipped step only loosens it. */
function added(d: CaseDecision): number {
  const has = (re: RegExp): boolean => d.action.materials.some((m) => re.test(m));
  const exalt = has(/exalted/i) ? (d.action.omens.some((o) => /greater exaltation/i.test(o)) ? 2 : 1) : 0;
  return exalt + (has(/regal/i) ? 1 : 0) + (has(/greater essence/i) ? 1 : 0) + (boneIn(d.action.materials) ? 1 : 0);
}

const isFresh = (d: CaseDecision): boolean => /white|normal|magic/i.test(d.state.rarity ?? "");

export function historyOf(c: CraftCase, n: number): History {
  const until = c.decisions.filter((d) => d.n <= n);
  const fresh = until.map(isFresh).lastIndexOf(true);
  const before = until.slice(Math.max(0, fresh)).filter((d) => d.n < n);
  const bone = [...before].reverse().find((d) => boneIn(d.action.materials) != null);
  const magic = fresh >= 0 ? until[fresh]! : null;
  return {
    bone: bone ? boneIn(bone.action.materials)! : "p",
    lich: bone ? lichIn(bone.action.omens) : null,
    astrid: before.some((d) => d.action.materials.some((m) => /astrid/i.test(m))),
    serle: before.some((d) => d.action.materials.some((m) => /serle/i.test(m))),
    tiers: new Map(until.flatMap((d) => d.state.mods.flatMap((m) => (m.tier == null ? [] : [[template(m.text), m.tier] as const])))),
    buried: before.reduce<Buried | null>(after, null),
    // a magic item holds two mods at most
    bound: magic ? 2 + before.reduce((sum, d) => sum + added(d), 0) : null,
    magicSides: magic ? magic.state.mods.flatMap((m) => (m.side ? [m.side] : [])) : [],
  };
}
