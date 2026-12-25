/**
 * What each rule does to the SHAPE of an item (adds, removes, rerolls), by rule id. It restates the
 * `effect` text of the rule tables in a form "My item, what now?" can filter on; no odds. A test
 * fails when a rule has no entry here. Client-safe: no imports.
 */

export type Side = "prefix" | "suffix";

export interface Adds {
  count: 1 | 2;
  /** "open": whatever slot is free; "chosen": the essence or alloy you pick decides. */
  side: Side | "open" | "chosen";
  /** The mod can only go into a free slot, so a full other side forces this one. Not so for bones:
   *  which side an unsteered bone takes is not in the KB. */
  capForces: boolean;
  /** Turns a magic item rare first, which opens both sides. */
  toRare?: boolean;
}

/** "when-full": a bone removes a mod only where there is no room for the new one (KB §5). */
export type Removes = "random" | "lowest-level" | "desecrated" | "all" | "when-full";

export interface MoveEffect {
  adds: Adds | null;
  removes: Removes | null;
  /** Side the removal is limited to. */
  side: Side | null;
  /** Changes a mod without removing it: its numbers, or the options of a pending reveal. */
  rerolls?: "values" | "reveal";
}

const orb: Adds = { count: 1, side: "open", capForces: true };
const bone: Adds = { count: 1, side: "open", capForces: false };
const written: Adds = { count: 1, side: "chosen", capForces: true };
const into = (side: Side, count: 1 | 2 = 1): Adds => ({ count, side, capForces: true });

const adds = (a: Adds): MoveEffect => ({ adds: a, removes: null, side: null });
const swaps = (a: Adds, removes: Removes, side: Side | null = null): MoveEffect => ({ adds: a, removes, side });
const takes = (removes: Removes, side: Side | null = null): MoveEffect => ({ adds: null, removes, side });
const NOTHING: MoveEffect = { adds: null, removes: null, side: null };

const EFFECTS: Readonly<Record<string, MoveEffect>> = {
  transmute: adds(orb),
  aug: adds(orb),
  regal: adds({ ...orb, toRare: true }),
  exalt: adds(orb),
  alchemy: swaps({ ...orb, toRare: true }, "all"),
  chaos: swaps(orb, "random"),
  annul: takes("random"),
  divine: { ...NOTHING, rerolls: "values" },
  fracture: NOTHING,
  catalyst: NOTHING,
  essence: adds({ ...written, toRare: true }),
  "essence-greater": adds({ ...written, toRare: true }),
  "essence-perfect": swaps(written, "random"),
  alloy: swaps(written, "random"),
  "omen-sinistral-exaltation": adds(into("prefix")),
  "omen-dextral-exaltation": adds(into("suffix")),
  "omen-greater-exaltation": adds({ ...orb, count: 2 }),
  "omen-sinistral-greater-exaltation": adds(into("prefix", 2)),
  "omen-dextral-greater-exaltation": adds(into("suffix", 2)),
  "omen-catalysing-exaltation": adds(orb),
  "omen-sinistral-erasure": swaps(orb, "random", "prefix"),
  "omen-dextral-erasure": swaps(orb, "random", "suffix"),
  "omen-whittling": swaps(orb, "lowest-level"),
  "omen-whittling-sinistral": swaps(orb, "lowest-level", "prefix"),
  "omen-whittling-dextral": swaps(orb, "lowest-level", "suffix"),
  "omen-sinistral-annulment": takes("random", "prefix"),
  "omen-dextral-annulment": takes("random", "suffix"),
  "omen-sinistral-crystallisation": swaps(written, "random", "prefix"),
  "omen-dextral-crystallisation": swaps(written, "random", "suffix"),
  "bone-gnawed": swaps(bone, "when-full"),
  "bone-preserved": swaps(bone, "when-full"),
  "bone-ancient": swaps(bone, "when-full"),
  "omen-sinistral-necromancy": swaps(into("prefix"), "when-full", "prefix"),
  "omen-dextral-necromancy": swaps(into("suffix"), "when-full", "suffix"),
  "omen-liege": swaps(bone, "when-full"),
  "omen-sovereign": swaps(bone, "when-full"),
  "omen-blackblooded": swaps(bone, "when-full"),
  "omen-putrefaction": swaps(bone, "all"),
  "omen-abyssal-echoes": { ...NOTHING, rerolls: "reveal" },
  "omen-light": takes("desecrated"),
  "liquid-potent-contempt": swaps(bone, "random"),
  "liquid-potent-ferocity": swaps(bone, "random"),
  // the KB states the removal for the Potent tier only, so none is claimed for the Ancient one
  "liquid-ancient-contempt": adds(bone),
  "liquid-ancient-ferocity": adds({ count: 1, side: "suffix", capForces: true }),
};

/** Greater / Perfect orbs differ only by floor, so they share their base orb's entry. */
export function moveEffect(ruleId: string): MoveEffect {
  const effect = EFFECTS[ruleId.replace(/^(exalt|regal|aug|transmute|chaos)-(greater|perfect)$/, "$1")];
  if (!effect) throw new Error(`no effect entry for craft rule "${ruleId}" — add it to intentEffects.ts`);
  return effect;
}
