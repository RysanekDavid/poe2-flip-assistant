import { boneIn, isReveal, lichIn } from "./history";
import type { CaseDecision } from "./schema";

/** The expert's choice in the engine's words: a currency use, a way out, or neither. */

export interface ArmedOmen {
  /** The engine's word for it in an action id. */
  key: string;
  materialId: string;
}

export type ExpertMove =
  /** `id` is without omens; a mark still lacks the mod it goes on ("mark.35"). */
  | { kind: "action"; id: string; omens: readonly ArmedOmen[] }
  /** `reroll`: whether the expert was ready to pay for a second set; null where the case does not say. */
  | { kind: "reveal"; reroll: boolean | null }
  | { kind: "exit" }
  | { kind: "start" }
  /** Goes on crafting: the choice is the next currency the case uses; `sameItem`: only if it is on this very item. */
  | { kind: "go-on"; sameItem: boolean }
  | { kind: "other"; why: string };

const slug = (name: string): string => name.toLowerCase().replace(/\(.*\)/, "").trim().replace(/[^a-z]+/g, "-").replace(/-$/, "");
const gradeOf = (name: string): string => (/perfect/i.test(name) ? "perfect" : /greater/i.test(name) ? "greater" : "base");

const sideKey = (omen: string): string => (/sinistral/i.test(omen) ? "sinistral" : "dextral");

/** Which currency an omen is used up by, and its word in the engine's ids. */
const OMENS: ReadonlyArray<{ omen: RegExp; with: RegExp; key: (omen: string) => string }> = [
  { omen: /greater exaltation/i, with: /exalted/i, key: () => "two" },
  { omen: /(sinistral|dextral) exaltation/i, with: /exalted/i, key: sideKey },
  { omen: /whittling/i, with: /chaos/i, key: () => "whittling" },
  { omen: /erasure/i, with: /chaos/i, key: sideKey },
  { omen: /annulment/i, with: /annul/i, key: sideKey },
  { omen: /omen of light/i, with: /annul/i, key: () => "light" },
  { omen: /necromancy/i, with: /jawbone/i, key: sideKey },
  { omen: /liege|blackblooded|sovereign/i, with: /jawbone/i, key: (o) => lichIn([o])! },
  { omen: /crystallisation/i, with: /perfect essence|alloy/i, key: sideKey },
];
/** Armed early, but only used up by a reroll at the reveal: the engine charges it there. */
const USED_LATER = /abyssal echoes/i;

/** Omens this material uses up, in the order the engine names them; a string says which one fits nothing listed. */
function omensOf({ action: a }: CaseDecision, first: string): ArmedOmen[] | string {
  const armed: Array<ArmedOmen & { rank: number }> = [];
  for (const omen of a.omens) {
    if (USED_LATER.test(omen)) continue;
    const rank = OMENS.findIndex((o) => o.omen.test(omen));
    const known = OMENS[rank];
    if (!known || !a.materials.some((m) => known.with.test(m))) return `${omen} goes with none of the currencies listed`;
    // an omen for a currency further down the list is a later step
    if (known.with.test(first)) armed.push({ key: known.key(omen), materialId: slug(omen), rank });
  }
  return armed.sort((x, y) => x.rank - y.rank).map(({ key, materialId }) => ({ key, materialId }));
}

function orbId(orb: string): string | null {
  if (/exalted/i.test(orb)) return `exalt.${gradeOf(orb)}`;
  if (/chaos/i.test(orb)) return `chaos.${gradeOf(orb)}`;
  if (/annul/i.test(orb)) return "annul.plain";
  if (/transmutation/i.test(orb)) return `transmute.${gradeOf(orb)}`;
  if (/augmentation/i.test(orb)) return `augment.${gradeOf(orb)}`;
  if (/regal/i.test(orb)) return `regal.${gradeOf(orb)}`;
  if (/fracturing/i.test(orb)) return "fracture";
  return null;
}

const MARK_FLOOR: Readonly<Record<string, number>> = { sanguine: 35, sovereign: 50, crimson: 0 };

/** The first thing used decides: one decision can list everything up to the next look at the item. */
function materialId(first: string): string | null {
  if (/^greater essence/i.test(first)) return `essence.${slug(first)}`;
  if (/^perfect essence|alloy/i.test(first)) return `write.${slug(first)}`;
  if (/astrid/i.test(first)) return "socket.astrid";
  if (/serle/i.test(first)) return "socket.serle";
  const bone = boneIn([first]);
  if (bone) return `bone.${bone}`;
  const iron = /(sanguine|sovereign|crimson) iron/i.exec(first)?.[1]?.toLowerCase();
  return iron ? `mark.${MARK_FLOOR[iron]}` : orbId(first);
}

const PART_OF_SALE = /divine|rune|whetstone|artificer/i;

const rerollSaid = ({ action: a }: CaseDecision): boolean | null => (/without (a |the )?reroll/i.test(a.do) ? false : a.omens.some((o) => USED_LATER.test(o)) || /with a reroll|use the reroll/i.test(a.do) ? true : null);

export function expertMove(d: CaseDecision): ExpertMove {
  const { materials, omens: armed, do: text } = d.action;
  if (/^(buy|collect)|buy base/i.test(text)) return { kind: "start" };
  if (/^craft on/i.test(text)) return { kind: "go-on", sameItem: false };
  // what the expert refuses to do is no way out: the choice is what happens to the item instead
  if (/^(don't|do not)\b/i.test(text) && materials.length === 0) return { kind: "go-on", sameItem: true };
  if (/^(keep )?annul/i.test(text) && materials.length + armed.length === 0) return { kind: "action", id: "annul.plain", omens: [] };
  if (isReveal(d)) return { kind: "reveal", reroll: rerollSaid(d) };
  const using = materials.filter((m) => !PART_OF_SALE.test(m) || /astrid/i.test(m));
  const id = using[0] ? materialId(using[0]) : null;
  if (id) {
    const omens = omensOf(d, using[0]!);
    return typeof omens === "string" ? { kind: "other", why: omens } : { kind: "action", id, omens };
  }
  if (materials.length > 0 && using.length === 0) return { kind: "exit" };
  if (/price check|list|sell|stop|finish|keep the|skip/i.test(text)) return { kind: "exit" };
  return { kind: "other", why: "no single currency use, sale or purchase" };
}
