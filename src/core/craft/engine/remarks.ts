import type { CraftCatalog } from "../../tools/craftmoves/catalog";
import { isWanted, type CompiledTarget } from "./compile";
import { modName } from "./modText";

/** What a plan takes for granted and leaves out, once in exact words and once for the player. */

export interface Remark {
  text: string;
  /** The same for somebody who only plays the game; null when it only matters to whoever checks the engine. */
  plain: string | null;
}

/**
 * Shares of players and video references belong in no document at all: the evidence behind a target is kept
 * outside this repository.
 */
const SOURCED = /\bworn\b|% of (the )?(players|characters|bows|items worn)|\b\d{1,2}:\d{2}\b/;

/** Player remarks say what follows for the player, not how anybody found out: file names and internal ids stay in the developer ones. */
const FOUND_OUT = /\b[\w/-]+\.(ts|json|md|csv|mts)\b|\b[a-z]+(-[a-z]+)+\.|\b(LocalAdd|LocalIncreas|AbyssMod)\w*/;

export function plainText(n: Remark): string | null {
  if (n.plain != null && (SOURCED.test(n.plain) || FOUND_OUT.test(n.plain))) throw new Error(`craft engine: not for players: "${n.plain}"`);
  return n.plain;
}

/** A plain string is a remark for developers. */
export type Note = string | Remark;

export const forPlayers = (text: string): Remark => ({ text, plain: text });
export function textOf(n: Note): string {
  const text = typeof n === "string" ? n : n.text;
  if (SOURCED.test(text)) throw new Error(`craft engine: this belongs with the evidence, not in a document: "${text}"`);
  return text;
}

/** Modelling assumptions with no counted evidence. Printed with every plan. */
export const ASSUMPTIONS: readonly Remark[] = [
  {
    text: "Annulment, Chaos, Perfect Essences, bones and the Fracturing Orb pick evenly among the mods they may take.",
    plain: "When something removes, replaces or fractures a random mod, every mod it can pick is taken to be equally likely.",
  },
  {
    text: "A bone on an item with room on both sides lands on either side equally often.",
    plain: "A bone on an item with room on both sides is taken to add a prefix or a suffix equally often.",
  },
  {
    text: "Each reveal option after the first is a lich mod 8% of the time; the lich mods of a side are equally likely.",
    plain: "At the Well of Souls one of the three options is taken to be a mod of Amanamu, Kurgal or Ulaman every time, each of the others 8 times in 100.",
  },
  {
    text: "A crafted mod can't be marked, and an unrevealed mod can't be marked (neither has been shown).",
    plain: "A Forgemark is taken never to replace a crafted or an unrevealed mod. Nobody has shown whether it can.",
  },
  {
    text: "A guaranteed mod needs an item level of at least its modifier level.",
    plain: "An essence or alloy is only used when the item level is high enough for its mod.",
  },
  {
    text: "Omen of Abyssal Echoes is used up only by the reroll (one observed case; early-access reports say by any reveal while it is active, which is checked as another reading).",
    plain: "An Omen of Abyssal Echoes is taken to be used up only when you reroll, not by every reveal. That is not proven.",
  },
  { text: "Marks are used on rare items only.", plain: "Forgemarks are only used on rares." },
  { text: "For Omen of Whittling every unwanted mod counts as rolled by a Perfect orb (modifier level 50 or more): an item does not remember what rolled it, and high ones shield a wanted mod less.", plain: null },
];

/** What no search tries, whatever the target. */
const NEVER_TRIED: readonly Remark[] = [
  {
    text: "A rare that lost every mod the target is built around is sold or dropped, not crafted on.",
    plain: "A rare that lost the mods the craft is built around is given up, never repaired.",
  },
  {
    text: "One mark per item. Two at once were worth less than 1% on the goals tried.",
    plain: "At most one Forgemark is used per item.",
  },
  { text: "Omen of Whittling without an Erasure omen is used only while the unwanted mods are all on one side: with some on both, the high-level ones stay and it never gets to them.", plain: null },
  { text: "Essences and alloys are tried only when they write a wanted mod.", plain: "Essences and alloys are only tried when they add a mod you want." },
  {
    text: "Orb of Alchemy is not tried: it throws away the mods of a magic item and rolls four random ones with no minimum modifier level. On a white base a plan with it could be cheaper; nobody worked that out.",
    plain: "Orb of Alchemy is not tried. On a white base it might save money; nobody worked that out.",
  },
  {
    text: "Lesser and normal essences are not tried: they turn a magic item rare like the Greater one, with a lower tier of the same mod.",
    plain: "Lesser and normal essences are not tried: their mod is weaker than the Greater one's.",
  },
  {
    text: "Corrupted and special essences (Hysteria, Delirium, Horror, Insanity, the Abyss, the Breach) are not tried: which mod they write on this kind of item is not in the checked data.",
    plain: "The Essences of Hysteria, Delirium, Horror, Insanity, the Abyss and the Breach are not tried: nobody checked which mod they add here.",
  },
];

/** Wanted mods of which several tiers count as one: only those the target doesn't keep apart. */
function averagedKinds(targets: readonly CompiledTarget[]): string[] {
  const labels = targets.flatMap((t) => [...t.classes.values()].filter((c) => isWanted(c) && t.families.some((f) => f.tiers.filter((x) => x.classId === c.id).length > 1)).map((c) => c.label));
  return [...new Set(labels)];
}

/** Mods with a lower modifier level come from weak orbs only. */
const USUAL_LEVEL = 35;

/**
 * Mods an orb can add that count for nothing because nobody measured what they are worth. Said by name: some of
 * them do raise a price, so an orb spent only to get one looks like a loss here for want of a number.
 * `onWhat`: said where a mod was priced, but not on items as weak as this one or beside the wished mods.
 */
export function unpricedMods(cat: CraftCatalog, targets: readonly CompiledTarget[], isPriced: (modId: string) => boolean, onWhat = ""): Remark[] {
  const names = targets.flatMap((t) => t.families.filter((f) => f.lich == null).flatMap((f) => {
    const good = f.tiers.filter((x) => x.level >= USUAL_LEVEL);
    return good.length === 0 || good.some((x) => isWanted(t.classes.get(x.classId)!) || isPriced(x.modId)) ? [] : [modName(cat.mods[good[0]!.modId]!.text)];
  }));
  const list = [...new Set(names)].sort();
  return list.length === 0 ? [] : [forPlayers(`These mods count for nothing here, because nobody measured what they are worth${onWhat}. If you want one, spending an orb on it can pay although the plan does not: ${list.join("; ")}.`)];
}

/** What the search for these targets does not try. Each can only leave value out, never invent any. Printed with every plan. */
export function searchLimits(targets: readonly CompiledTarget[]): Remark[] {
  const averaged = averagedKinds(targets);
  if (averaged.length === 0) return [...NEVER_TRIED];
  return [...NEVER_TRIED, {
    text: `Tiers that count as one mod with their average value, so the plan never replaces one of them by a better one: ${averaged.join("; ")}.`,
    plain: `The plan does not tell the tiers of these mods apart, so it never swaps one for a better tier: ${averaged.join("; ")}.`,
  }];
}
