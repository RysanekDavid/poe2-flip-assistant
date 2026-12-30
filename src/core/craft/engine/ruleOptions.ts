/**
 * Points where the evidence allows more than one reading. The engine solves one (the pessimistic one,
 * except for the reroll omen: there it is the only one anybody has shown) and re-solves the others: when the first action changes, the answer is a close call, not a fact.
 * Evidence for each line: docs/research/poe2-crafting-knowledge.md, "Rules the craft engine uses".
 */
export interface RuleOptions {
  /** How many of the three reveal options a lich omen makes that lich's: the text guarantees one. */
  lichOptions: 1 | 3;
  /** Where a mark comes back: its own side (every seen case), or any side with room. */
  reforgeSide: "same" | "any-open";
  /** A family wholly below a floor keeps only its best reachable tier, or all of them. */
  softFloor: "best-tier" | "all-tiers";
  /** When an active Omen of Abyssal Echoes is used up: by the reroll it allows, or by any reveal. */
  echoes: "on-reroll" | "every-reveal";
}

export const PESSIMISTIC_RULES: RuleOptions = { lichOptions: 1, reforgeSide: "same", softFloor: "best-tier", echoes: "on-reroll" };

export interface RuleVariant {
  id: string;
  label: string;
  /** The same for a player. */
  plain: string;
  rules: RuleOptions;
}

export const RULE_VARIANTS: readonly RuleVariant[] = [
  { id: "lich-three", label: "a lich omen makes all three options that lich's", plain: "an omen that promises a mod of one lich makes all three options mods of that lich, not just one", rules: { ...PESSIMISTIC_RULES, lichOptions: 3 } },
  { id: "reforge-any-side", label: "a reforged mark can land on either side with room", plain: "the Reforging Bench can put the new mod on either side with room, not only where the marked one was", rules: { ...PESSIMISTIC_RULES, reforgeSide: "any-open" } },
  { id: "floor-all-tiers", label: "a family below the floor keeps all its tiers", plain: "a Greater or Perfect orb can still roll the low tiers of a mod that has no tier above the orb's minimum level", rules: { ...PESSIMISTIC_RULES, softFloor: "all-tiers" } },
  { id: "echoes-every-reveal", label: "Omen of Abyssal Echoes is used up by every reveal while active", plain: "an active Omen of Abyssal Echoes is used up by the reveal even when you don't reroll", rules: { ...PESSIMISTIC_RULES, echoes: "every-reveal" } },
];

/** The rules under one reading, by its id. */
export function rulesOf(id: string): RuleOptions {
  const found = RULE_VARIANTS.find((v) => v.id === id);
  if (!found) throw new Error(`no reading "${id}"; known: ${RULE_VARIANTS.map((v) => v.id).join(", ")}`);
  return found.rules;
}

/** Reveal model (200 counted bones, KB): options per reveal and the chance an extra one is a lich mod. */
export const REVEAL_OPTIONS = 3;
export const EXTRA_LICH_CHANCE = 0.08;
/** Lich modifiers are all modifier level 65, so a reveal below that item level has none. */
export const LICH_MIN_ILVL = 65;
export const ANCIENT_FLOOR = 40;
export const GNAWED_MAX_ILVL = 64;
/** An unfinished mark or unrevealed mod has modifier level 1 (RePoE Reforged*; KB §4 for bones). */
export const HIDDEN_MOD_LEVEL = 1;
/** Fracturing Orb: "at least 4 Fracturable modifiers", desecrated ones do not count (1.0.0). */
export const FRACTURE_MIN_MODS = 4;

export const MARK_ITEMS = [
  { floor: 0, id: "crimson-iron", label: "Crimson Iron", minIlvl: 1, maxIlvl: 64 },
  { floor: 35, id: "sanguine-iron", label: "Sanguine Iron", minIlvl: 35, maxIlvl: 100 },
  { floor: 50, id: "sovereign-iron", label: "Sovereign Iron", minIlvl: 50, maxIlvl: 100 },
] as const;
