import type { AffixSide } from "../craftmoves/catalog";
import { catalystById, QUALITY_PER_CATALYST, QUALITY_PER_CATALYST_NOTE } from "./catalystTags";
import { band, useOf } from "./expectation";
import { BREACH_ESSENCE_ID, ESSENCE_OUTCOMES } from "./essenceOutcomes";
import { makeMove, mat, once, sideOmen, step } from "./methodKit";
import { sources } from "./sources";
import { essenceMat, junkRemoval } from "./methodsWrite";
import { exact } from "./odds";
import { craftedSlotUsed, hasKind, itemQualityCap, junk, openOf, SIDES, withAffixes, without } from "./state";
import type { Method, Move, PlanCtx, PlanState } from "./types";

/**
 * Finished-item catalyst quality (an optional goal). Plain catalysts reach the base cap (20% +
 * "Maximum Quality" implicits: Breach Ring 40%, Refined Breach Ring 45%). Essence of the Breach raises
 * it by 20%, up to the 50% hard cap. Since 1.0.0 that essence writes a FRACTURED crafted mod ("Essence
 * of the Breach now applies +20% to Maximum Quality as a Fractured Modifier", poe2db Version_1.0.0):
 * the creators' "catalyse, then strip the essence mod and keep the quality" (CZepweLtKwA) is gone, so
 * the mod keeps a prefix, the crafted slot and the item's fracture for good. Catalysing Exaltation
 * consumes the quality, so the search only keeps it when no catalysed slam follows.
 */

function catalystUnits(pct: number): number {
  return pct / QUALITY_PER_CATALYST;
}

function catalyseFinish(state: PlanState, ctx: PlanCtx): Move[] {
  const goal = ctx.quality;
  const cap = itemQualityCap(ctx, state);
  if (!goal || cap == null || goal.pct > cap || state.rarity === "Normal") return [];
  if (state.catalyst === goal.catalyst && state.quality >= goal.pct) return [];
  const c = catalystById(goal.catalyst);
  const from = state.catalyst === goal.catalyst ? state.quality : 0;
  const move = makeMove(ctx, {
    methodId: "catalyse-finish",
    title: "Quality",
    next: { ...state, quality: goal.pct, catalyst: goal.catalyst },
    steps: [step({ do: `${c.mat.label} → quality to ${goal.pct}%.`, why: `Quality raises the magnitude of matching mods; a different catalyst type wipes the old quality. ${QUALITY_PER_CATALYST_NOTE}`, mats: [c.mat], sources: sources("kb-catalysts", "creators") })],
    uses: [useOf(c.mat, band(catalystUnits(goal.pct - from)))],
    odds: exact(1, "catalysts always add quality"),
    costBasis: "estimate",
    grade: "vp",
    checks: [{ state: { ...state, quality: 0, catalyst: null }, rules: ["catalyst"] }],
  });
  return move ? [move] : [];
}

/** Essence of the Breach over a throwaway, only when the quality goal needs the higher cap. */
function breachQuality(state: PlanState, ctx: PlanCtx): Move[] {
  const goal = ctx.quality;
  const cap = ctx.base.qualityCap;
  const row = ESSENCE_OUTCOMES.find((r) => r.essenceId === BREACH_ESSENCE_ID && r.itemClass === ctx.base.itemClass);
  if (!goal || cap == null || !row || goal.pct <= cap || state.rarity !== "Rare" || craftedSlotUsed(state)) return [];
  // whether the essence takes an item that already holds a fractured mod is stated nowhere: never planned
  if (hasKind(state, "fractured")) return [];
  return [null, ...SIDES].flatMap((steer) => breachMove(state, ctx, steer) ?? []);
}

function breachMove(state: PlanState, ctx: PlanCtx, steer: AffixSide | null): Move | null {
  const gone = junkRemoval(state, steer);
  if (!gone) return null;
  const after = withAffixes(state, without(state, gone));
  if (openOf(ctx, after, "prefix") < 1) return null;
  const crystal = steer ? sideOmen(steer, "Crystallisation") : null;
  const mats = [...(crystal ? [mat(crystal.key)] : []), essenceMat({ essenceId: BREACH_ESSENCE_ID, label: "Essence of the Breach" })];
  return makeMove(ctx, {
    methodId: `breach-quality${steer ? `:${steer}` : ""}`,
    title: "Raise the quality cap",
    next: withAffixes(after, [...after.affixes, junk("prefix", "fractured", "breach-quality")]),
    steps: [
      step({
        do: `${mats.map((m) => m.label).join(" + ")} → "+20% to Maximum Quality".`,
        why: `It removes the throwaway (the only removable mod${steer ? " on that side" : ""}) and writes the quality mod as a FRACTURED crafted prefix: it stays for good, so it uses up one prefix, the crafted slot and the item's one fracture.`,
        mats,
        sources: sources("kb-essences", "poe2db"),
        check: `"+20% to Maximum Quality" on the item, fractured.`,
      }),
    ],
    uses: mats.map(once),
    odds: exact(1, "the removal hits the only candidate; the write is guaranteed"),
    grade: "vp",
    checks: [{ state, rules: [crystal ? crystal.rule : "essence-perfect"] }],
  });
}

export const QUALITY_METHODS: readonly Method[] = [
  { id: "breach-quality", order: 25, moves: breachQuality },
  { id: "catalyse-finish", order: 90, moves: catalyseFinish },
];
