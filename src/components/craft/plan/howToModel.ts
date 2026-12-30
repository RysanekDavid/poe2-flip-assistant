import type { DocStep } from "../../../core/craft/engine/planDocument";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { diffItems } from "../../ui/item/itemDiff";
import { itemView, type ItemContext } from "./docItemView";
import { percent } from "./money";

/**
 * What to click, for a player who has never done it. The words on using a material are the game's
 * own, from its catalog, or the fact-checked ones below; omens come first because they must be on
 * before the orb is used.
 */

type HowTo = ServedPlan["howTo"];
type Material = NonNullable<DocStep["action"]>["materials"][number];

export interface Instruction {
  text: string;
  /** Where in the game this is done. */
  where?: string;
}

export const WELL_OF_SOULS = "Well of Souls: Act 2, unlocked by the quest The Well of Souls; in endgame it is on the Atlas and appears after your first Abyss.";
export const REFORGING_BENCH =
  "Reforging Bench: next to Varric in Clearfell Encampment, unlocked by the Act 1 quest Forged in Blood; it can also be placed in your hideout.";

export const OMEN_RULE = "Right-click an omen in your inventory to make it active before you do the action it names. It is used up when it triggers.";
const ECHOES = "Before you click Reveal, right-click Omen of Abyssal Echoes in your inventory to make it active. It lets you reroll the three options once.";
export const ECHOES_COST = "The cost here counts the omen only when you reroll; it may also be used up without one.";
const BONE = "Using a bone on a Rare item adds a hidden (Unrevealed) Desecrated mod. If there is no free slot, a random mod is removed to make room.";
const SANGUINE = [
  "Use Sanguine Iron on a weapon or quiver and choose which mod to replace with the mark. You choose what goes, not what you get back.",
  "The new mod is at least modifier level 35.",
];
const ONE_REFORGE = "Put every mark on before you reforge: an item with a fractured mod can't be marked again.";
const ASTRID = " The bow can then hold a second crafted mod. The rune cannot be taken out again.";
const REFORGE = "Reforge the item at Varric's Reforging Bench. Each Forgemark turns into a new random Fractured mod: it can never be removed or changed.";

const materialLine = (m: Material, howTo: HowTo): Instruction => {
  const known = howTo[m.id]?.directions;
  return { text: known ? `${m.label}: ${known}` : `Use ${m.label}.` };
};

/** The mod a Forgemark is put on: the one the item no longer has afterwards. */
function markedMod(step: DocStep, context: ItemContext): string | null {
  const after = step.outcomes[0];
  if (!after) return null;
  const { gone } = diffItems(itemView(step.item, context), itemView(after.item, context));
  const lost = gone.find((l) => !/^(unrevealed|mark)\|/.test(l.key));
  if (!lost) return null;
  // two mods can read the same; what made one of them is how the game tells them apart
  const how = lost.origin === "desecrated" || lost.origin === "crafted" || lost.origin === "fractured" ? ` (the ${lost.origin} one)` : "";
  return `${lost.text}${how}`;
}

function revealLines(step: DocStep): Instruction[] {
  const reroll = step.action?.reroll;
  return [
    ...(reroll ? [{ text: `${ECHOES} You will want the reroll in about ${percent(reroll.chance)} of reveals. ${ECHOES_COST}` }] : []),
    { text: "Reveal the hidden mod at the Well of Souls and pick one of the three offered.", where: WELL_OF_SOULS },
  ];
}

function markLines(step: DocStep, howTo: HowTo, context: ItemContext): Instruction[] {
  const materials = step.action!.materials;
  const use = materials.flatMap((m) => (m.id === "sanguine-iron" ? SANGUINE.slice(0, 1).map((text) => ({ text })) : [materialLine(m, howTo)]));
  const lost = markedMod(step, context);
  return [
    ...use,
    ...(lost ? [{ text: `Replace this one: ${lost}.` }] : []),
    ...(materials.some((m) => m.id === "sanguine-iron") ? [{ text: SANGUINE[1]! }] : []),
    { text: ONE_REFORGE },
  ];
}

/** A rune needs a socket to go into, so the orb that makes one comes first. */
function socketLines(materials: readonly Material[], howTo: HowTo): Instruction[] {
  const orbs = materials.filter((m) => m.id === "artificers");
  const runes = materials.filter((m) => m.id !== "artificers");
  return [
    ...orbs.map((m) => ({ text: `If the bow has no empty augment socket, add one first: each ${m.label} adds one, and the plan counts ${m.qty}. ${materialLine(m, howTo).text}` })),
    ...runes.map((m) => ({
      text: m.id === "astrids-creativity" ? `Put ${m.label} into an empty augment socket on the bow.${ASTRID}` : `Put a ${m.label} into each empty augment socket on the bow.`,
    })),
  ];
}

export function instructionsOf(step: DocStep, howTo: HowTo, context: ItemContext): Instruction[] {
  const { action } = step;
  if (!action) return [];
  if (action.kind === "reveal") return revealLines(step);
  if (action.kind === "reforge") return [{ text: REFORGE, where: REFORGING_BENCH }];
  const isOmen = (m: Material): boolean => howTo[m.id]?.omen === true;
  const omens = action.materials.filter(isOmen).map((m) => m.label);
  const first = omens.length > 0 ? [{ text: `Turn on first: ${omens.join(", ")}. ${OMEN_RULE}` }] : [];
  if (action.kind === "mark") return [...first, ...markLines({ ...step, action: { ...action, materials: action.materials.filter((m) => !isOmen(m)) } }, howTo, context)];
  if (action.kind === "socket") return [...first, ...socketLines(action.materials, howTo)];
  const use = action.materials.filter((m) => !isOmen(m)).map((m) => materialLine(m, howTo));
  return [...first, ...use, ...(action.kind === "bone" ? [{ text: BONE }] : [])];
}
