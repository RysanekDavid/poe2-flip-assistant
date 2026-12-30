import { isWanted } from "../compile";
import { FRACTURE_MIN_MODS } from "../ruleOptions";
import { allSlots, isDesecrated, isFull, lockedCount, markCount, modToken, openOn, removable, replaceSlot, SIDES, slotInfo, type SlotRef } from "../state";
import type { AffixSide, EngineAction, EngineState, MaterialUse } from "../types";
import { addRandom, bothSidesOpen, ifPossible, removeEvenly, SIDE_OMENS, then, use, type ActionCtx, type Generator, type Outcome, type SideOmen } from "./kit";
import { lowestLevelPick } from "./whittle";

/** Plain orbs: each adds or removes random mods. Floors are item text (KB §1). */

interface Grade {
  key: "base" | "greater" | "perfect";
  id: string;
  label: string;
  floor: number;
}

const grades = (base: [string, string], greater: [string, string, number], perfect: [string, string, number]): readonly Grade[] => [
  { key: "base", id: base[0], label: base[1], floor: 0 },
  { key: "greater", id: greater[0], label: greater[1], floor: greater[2] },
  { key: "perfect", id: perfect[0], label: perfect[1], floor: perfect[2] },
];

const TRANSMUTES = grades(["transmute", "Orb of Transmutation"], ["greater-orb-of-transmutation", "Greater Orb of Transmutation", 44], ["perfect-orb-of-transmutation", "Perfect Orb of Transmutation", 70]);
const AUGMENTS = grades(["aug", "Orb of Augmentation"], ["greater-orb-of-augmentation", "Greater Orb of Augmentation", 44], ["perfect-orb-of-augmentation", "Perfect Orb of Augmentation", 70]);
const REGALS = grades(["regal", "Regal Orb"], ["greater-regal-orb", "Greater Regal Orb", 35], ["perfect-regal-orb", "Perfect Regal Orb", 50]);
const EXALTS = grades(["exalted", "Exalted Orb"], ["greater-exalted-orb", "Greater Exalted Orb", 35], ["perfect-exalted-orb", "Perfect Exalted Orb", 50]);
const CHAOS = grades(["chaos", "Chaos Orb"], ["greater-chaos-orb", "Greater Chaos Orb", 35], ["perfect-chaos-orb", "Perfect Chaos Orb", 50]);

/** Floored currency "cannot be used on items with an item level below the Minimum Modifier Level". */
const usable = (ctx: ActionCtx, list: readonly Grade[]): readonly Grade[] => list.filter((g) => ctx.target.spec.ilvl >= g.floor);

const transmute: Generator = (ctx, s) =>
  s.rarity !== "N" ? [] : usable(ctx, TRANSMUTES).flatMap((g) => ifPossible("transmute", `transmute.${g.key}`, g.label, [use(g.id, g.label)], addRandom(ctx, { ...s, rarity: "M" }, SIDES, g.floor)));

const augment: Generator = (ctx, s) =>
  s.rarity !== "M" || isFull(s) ? [] : usable(ctx, AUGMENTS).flatMap((g) => ifPossible("augment", `augment.${g.key}`, g.label, [use(g.id, g.label)], addRandom(ctx, s, SIDES, g.floor)));

const regal: Generator = (ctx, s) =>
  s.rarity !== "M" ? [] : usable(ctx, REGALS).flatMap((g) => ifPossible("regal", `regal.${g.key}`, g.label, [use(g.id, g.label)], addRandom(ctx, { ...s, rarity: "R" }, SIDES, g.floor)));

const GREATER_EXALTATION = use("omen-of-greater-exaltation", "Omen of Greater Exaltation");

/** Side omens are offered only where they change something: with one open side they buy nothing. */
const exalt: Generator = (ctx, s) => {
  if (s.rarity !== "R" || isFull(s)) return [];
  const steered = bothSidesOpen(s) ? SIDE_OMENS.map((o) => ({ key: o.key, sides: [o.side] })) : [];
  const targets: ReadonlyArray<{ key: SideOmen["key"] | null; sides: readonly AffixSide[] }> = [{ key: null, sides: SIDES }, ...steered];
  return usable(ctx, EXALTS).flatMap((g) =>
    targets.flatMap((t) => {
      const omen = t.key ? [use(`omen-of-${t.key}-exaltation`, `Omen of ${t.key === "dextral" ? "Dextral" : "Sinistral"} Exaltation`)] : [];
      const suffix = t.key ? `+${t.key}` : "";
      const one = addRandom(ctx, s, t.sides, g.floor);
      const single = ifPossible("exalt", `exalt.${g.key}${suffix}`, g.label, [use(g.id, g.label), ...omen], one);
      const room = t.sides.reduce((n, side) => n + openOn(s, side), 0);
      if (room < 2) return single;
      const two = then(one, (x) => addRandom(ctx, x, t.sides, g.floor));
      return [...single, ...ifPossible("exalt", `exalt.${g.key}+two${suffix}`, `${g.label}, two mods`, [use(g.id, g.label), GREATER_EXALTATION, ...omen], two)];
    }),
  );
};

const annul: Generator = (_ctx, s) => {
  if (s.rarity === "N") return [];
  const orb = use("annul", "Orb of Annulment");
  const all = removable(s);
  if (all.length === 0) return [];
  const steered = SIDE_OMENS.flatMap((o) => {
    const refs = removable(s, o.side);
    if (refs.length === 0 || refs.length === all.length) return [];
    return ifPossible("annul", `annul.${o.key}`, "Orb of Annulment", [orb, use(`omen-of-${o.key}-annulment`, `Omen of ${o.key === "dextral" ? "Dextral" : "Sinistral"} Annulment`)], removeEvenly(s, refs));
  });
  const desecrated = all.filter((r) => isDesecrated(r.token));
  const light = desecrated.length === 1 && s.rarity === "R" && all.length > 1 ? ifPossible("annul", "annul.light", "Orb of Annulment", [orb, use("omen-of-light", "Omen of Light")], removeEvenly(s, desecrated)) : [];
  return [...ifPossible("annul", "annul.plain", "Orb of Annulment", [orb], removeEvenly(s, all)), ...steered, ...light];
};

const chaos: Generator = (ctx, s) => {
  if (s.rarity !== "R") return [];
  const all = removable(s);
  if (all.length === 0) return [];
  const ways: Array<{ key: string; omens: MaterialUse[]; removed: Outcome[] }> = [{ key: "", omens: [], removed: removeEvenly(s, all) }];
  for (const o of SIDE_OMENS) {
    const refs = removable(s, o.side);
    if (refs.length > 0 && refs.length < all.length) ways.push({ key: `+${o.key}`, omens: [erasure(o)], removed: removeEvenly(s, refs) });
  }
  return [...ways.flatMap((w) => chaosWith(ctx, w.key, w.omens, w.removed)), ...whittlingActions(ctx, s)];
};

const erasure = (o: SideOmen): MaterialUse => use(`omen-of-${o.key}-erasure`, `Omen of ${o.key === "dextral" ? "Dextral" : "Sinistral"} Erasure`);

const chaosWith = (ctx: ActionCtx, key: string, omens: readonly MaterialUse[], removed: readonly Outcome[]): EngineAction[] =>
  usable(ctx, CHAOS).flatMap((g) => ifPossible("chaos", `chaos.${g.key}${key}`, g.label, [use(g.id, g.label), ...omens], then(removed, (x) => addRandom(ctx, x, SIDES, g.floor))));

/**
 * Limit of the plan's own search: Whittling on its own waits until all unwanted mods are on one side. An item does
 * not remember their levels, and with some on both sides the high ones stay: the plan would count on
 * hitting the other side on the next try, while in the game it takes the newest low one every time.
 */
const junkOnBothSides = (ctx: ActionCtx, all: readonly SlotRef[]): boolean =>
  new Set(all.flatMap((r) => {
    const i = slotInfo(r.token);
    return i.kind === "mod" && isWanted(ctx.target.classes.get(i.classId)!) ? [] : [r.side];
  })).size > 1;

function whittlingActions(ctx: ActionCtx, s: EngineState): EngineAction[] {
  const all = removable(s);
  if (all.length < 2) return [];
  const whittling = use("omen-of-whittling", "Omen of Whittling");
  const plain = ctx.scope.carefulWhittling && junkOnBothSides(ctx, all) ? [] : chaosWith(ctx, "+whittling", [whittling], lowestLevelPick(ctx.target, s));
  // with an Erasure omen the other side is out of reach, so what lies there doesn't matter
  const steered = SIDE_OMENS.flatMap((o) => {
    const own = removable(s, o.side).length;
    return own < 2 || own === all.length ? [] : chaosWith(ctx, `+whittling+${o.key}`, [whittling, erasure(o)], lowestLevelPick(ctx.target, s, o.side));
  });
  return [...plain, ...steered];
}

/** Never planned on an item with a mark: a player report says the orb can lock the mark for good. */
const fracture: Generator = (ctx, s) => {
  if (!ctx.scope.fracture || s.rarity !== "R" || lockedCount(s) > 0 || markCount(s) > 0) return [];
  const refs = removable(s).filter((r) => !isDesecrated(r.token));
  if (refs.length < FRACTURE_MIN_MODS) return [];
  const outcomes = refs.map((r) => ({ p: 1 / refs.length, state: replaceSlot(s, r, lockToken(r.token)) }));
  return ifPossible("fracture", "fracture", "Fracturing Orb", [use("fracturing-orb", "Fracturing Orb")], outcomes);
};

function lockToken(token: string): string {
  const i = slotInfo(token);
  if (i.kind !== "mod") throw new Error(`craft engine: ${token} can't be fractured`);
  return modToken(i.classId, { ...i, locked: true });
}

export const ORB_ACTIONS: Generator = (ctx: ActionCtx, s: EngineState): EngineAction[] =>
  allSlots(s).length === 0 && s.rarity !== "N" ? [...augment(ctx, s), ...regal(ctx, s), ...exalt(ctx, s)] : [transmute, augment, regal, exalt, annul, chaos, fracture].flatMap((g) => g(ctx, s));
