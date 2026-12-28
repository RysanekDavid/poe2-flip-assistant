import type { AffixSide } from "../craftmoves/catalog";
import { attemptsOf, failuresOf, useOf } from "./expectation";
import { aimsText, AUG_TIERS, EXALT_TIERS, makeMove, mat, once, sideOmen, step, targetText, TRANSMUTE_FOR_AUG, usableTier, type CurrencyTier } from "./methodKit";
import { addOdds } from "./odds";
import { sources } from "./sources";
import { aimable, anyJunkCount, hasKind, isJunk, junk, openOf, otherSide, SIDES, withAffixes, withLanded } from "./state";
import type { Band, Estimate, Method, Move, PlanAffix, PlanCtx, PlanState, ResolvedTarget, StepText } from "./types";

/**
 * Start over instead of repairing: while the item is still cheap, a miss takes the next base. Two
 * shapes: loops on white bases (transmute + augment, Alchemy on jewels), which count the bases they
 * use, and one-try steps later in a plan, whose miss restarts it (restartP). The one-try desecration
 * lives with its loop (methodsDesecrate.ts).
 */

/**
 * May a miss throw this item away? Only when what it throws away is known: a bought base needs its
 * price; a white one, and a magic one the planner picked itself, have a ranking stand-in (rank.ts,
 * purchaseRank.ts). A fractured mod was either paid for on the way or came with a rare bought for it,
 * whose price nobody gave: that one is repaired.
 */
export function mayStartOver(ctx: PlanCtx, state: PlanState): boolean {
  if (ctx.start.kind === "bought" && ctx.start.askDiv != null) return true;
  if (ctx.start.kind === "bought" && ctx.start.carried != null) return false;
  return !hasKind(state, "fractured");
}

/**
 * Another wanted mod landing instead counts as a miss in the odds (this step's plan goes on with `label`),
 * but the item is as good: the player must not be told to throw it away.
 */
const keepText = (label: string, others: number): string =>
  others === 0 ? "" : ` ${others === 1 ? "Your other wanted mod" : "One of your other wanted mods"} instead → keep the item: it now lacks ${label} rather than that one. The odds count it as a miss, so the cost shown is on the safe side.`;

const about = (tries: Band, noun: string): string => {
  const n = Math.max(1, Math.round(tries.point));
  return `about ${n} ${n === 1 ? noun : `${noun}s`}`;
};

/** The miss of a white-base loop: the next base. */
const nextBase = (label: string, noun: string, tries: Band, check: string, others = 0): StepText =>
  step({
    do: `No ${label} → next ${noun} (${about(tries, noun)} on average).${keepText(label, others)}`,
    why: `A miss is cheaper to throw away than to repair: an Orb of Annulment costs far more than another try. The ${noun}s are not in the bill.`,
    onFail: `Next ${noun}.`,
    retry: "self",
    check,
  });

/** The miss of a one-try step: no repair, the whole plan again on a new base. */
export const startOver = (label: string, tries: Band, check: string, why = "An Orb of Annulment would cost more than a new base with the same work, and could take a good mod. The bill counts the extra bases' work.", keep = ""): StepText =>
  step({ do: `No ${label} → stop here and start over on a new base (${about(tries, "base")} per hit).${keep}`, why, onFail: "Start over on a new base.", retry: "start", check });

/**
 * White base after white base: Transmute, Augment, and on a miss take the next base. An Annulment
 * costs hundreds of times a Greater Transmutation + Augmentation, so the loop above only pays where
 * bases are dear or Annulments cheap. Two shapes: Transmute alone leaves the wanted mod alone on the item;
 * with the Augmentation every base gets a mod on the wanted side (a magic item holds one per side),
 * twice the chance, but the other side then holds a throwaway.
 */
function baseRoll(state: PlanState, ctx: PlanCtx): Move[] {
  if (state.rarity !== "Normal" || ctx.base.allowance.p !== 0 || ctx.base.allowance.s !== 0) return [];
  const out: Move[] = [];
  for (const t of ctx.targets) {
    if (t.source !== "natural" || !aimable(ctx, state, t)) continue;
    for (const aug of AUG_TIERS.filter((a) => usableTier(ctx, a))) {
      for (const both of [false, true]) {
        const move = baseRollMove(state, ctx, t, aug, both);
        if (move) out.push(move);
      }
    }
  }
  return out;
}

/** How many other wanted mods the same draw can land. */
const alsoWanted = (ctx: PlanCtx, odds: ReturnType<typeof addOdds>, idx: number): number => ctx.targets.filter((x) => x.idx !== idx && (odds.p.get(x.idx) ?? 0) > 0).length;

function baseRollMove(state: PlanState, ctx: PlanCtx, t: ResolvedTarget, aug: CurrencyTier, both: boolean): Move | null {
  const trans = TRANSMUTE_FOR_AUG[aug.rule]!;
  const drawn = ctx.targets.filter((x) => x.source === "natural" && (!both || x.side === t.side) && aimable(ctx, state, x)).map((x) => x.idx);
  const odds = addOdds(ctx, state, { sides: both ? [t.side] : SIDES, floor: aug.floor, catalyst: null, quality: 0, junkAfter: 0 }, drawn);
  if ((odds.p.get(t.idx) ?? 0) <= 0) return null;
  const e = odds.estimate(t.idx);
  const tries = attemptsOf(e);
  const label = targetText(t.text);
  const other = otherSide(t.side);
  const one = withLanded(ctx, state, t.idx, "explicit", { rarity: "Magic" });
  const wrongSide: PlanState = { rarity: "Magic", affixes: [junk(other)], quality: 0, catalyst: null };
  return makeMove(ctx, {
    methodId: `base-roll-${both ? aug.rule : trans.rule}`,
    title: `${label} on a white base`,
    next: both ? withAffixes(one, [...one.affixes, junk(other)]) : one,
    steps: [
      step({ do: `${trans.label} on the base${both ? `; if it adds a ${other}, ${aug.label}` : ""}.`, why: `Normal → magic with one random mod${both ? `; a magic item holds one prefix and one suffix, so the Augmentation then adds a ${t.side}` : ""}${aug.floor ? `. The ${aug.floor} floor keeps lower tiers out` : ""}.`, sources: sources("kb-currency"), mats: both ? [mat(trans.key), mat(aug.key)] : [mat(trans.key)] }),
      nextBase(label, "white base", attemptsOf(e), `Magic, with ${label} (or a better tier)${both ? `; if the ${other} slot is still open, fill it with an ${aug.label}` : " and nothing else"}.`, alsoWanted(ctx, odds, t.idx)),
    ],
    uses: [useOf(mat(trans.key), tries), ...(both ? [useOf(mat(aug.key), tries)] : [])],
    bases: failuresOf(e),
    odds: e,
    grade: "vp",
    checks: [{ state, rules: [trans.rule] }, ...(both ? [{ state: wrongSide, rules: [aug.rule] }] : [])],
  });
}

/**
 * Jewels only: Alchemy on a white jewel until one or two wanted mods are among its four. A rare jewel
 * holds two prefixes and two suffixes at most, so four mods are always exactly 2 + 2 (KB §1, §3) and
 * the chance follows from two draws per side; no source says how the four split on a 3 + 3 item.
 */
function alchemyRoll(state: PlanState, ctx: PlanCtx): Move[] {
  if (state.rarity !== "Normal" || !ctx.base.jewel) return [];
  const wanted = ctx.targets.filter((t) => t.source === "natural" && aimable(ctx, state, t));
  // two slots of one pool are left out: their candidates overlap, so the two draws don't multiply
  const pairs = wanted.flatMap((a, i) => wanted.slice(i + 1).filter((b) => a.group == null || a.group !== b.group).map((b) => [a, b]));
  return [...wanted.map((t) => [t]), ...pairs].flatMap((ts) => alchemyRollMove(state, ctx, ts) ?? []);
}

/** The chance (at one end of the band) that a side's two draws hold every wanted mod of `ts` (one or two). */
function bothDraws(ctx: PlanCtx, state: PlanState, side: AffixSide, ts: readonly ResolvedTarget[], end: "point" | "low" | "high"): number {
  const rare = (affixes: PlanAffix[]): PlanState => withAffixes(state, affixes, { rarity: "Rare" });
  const draw = (item: PlanState, t: ResolvedTarget): number => {
    const odds = addOdds(ctx, item, { sides: [side], floor: null, catalyst: null, quality: 0, junkAfter: item.affixes.filter(isJunk).length }, [t.idx]);
    return (odds.p.get(t.idx) ?? 0) > 0 ? (odds.estimate(t.idx)[end] ?? 0) : 0;
  };
  const first = (t: ResolvedTarget): number => draw(rare([]), t);
  const after = (gone: ResolvedTarget, t: ResolvedTarget): number => draw(withLanded(ctx, rare([]), gone.idx, "explicit"), t);
  const [a, b] = ts;
  if (!a) return 1;
  const p = b ? first(a) * after(a, b) + first(b) * after(b, a) : first(a) + (1 - first(a)) * draw(rare([junk(side)]), a);
  return Math.min(1, p);
}

function alchemyRollMove(state: PlanState, ctx: PlanCtx, ts: readonly ResolvedTarget[]): Move | null {
  const at = (end: "point" | "low" | "high"): number => SIDES.reduce((p, side) => p * bothDraws(ctx, state, side, ts.filter((t) => t.side === side), end), 1);
  const point = at("point");
  if (!(point > 0)) return null;
  const e: Estimate = { point, low: at("low"), high: at("high"), basis: "estimate", formula: "4 mods = 2 prefixes + 2 suffixes: the chance that the wanted ones are among each side's two draws", inputs: { wanted: ts.length } };
  const label = aimsText(ts.map((t) => t.text)).join(" and ");
  let next = withAffixes(state, [], { rarity: "Rare" });
  for (const t of ts) next = withLanded(ctx, next, t.idx, "explicit");
  for (const side of SIDES) next = withAffixes(next, [...next.affixes, ...Array.from({ length: openOf(ctx, next, side) }, () => junk(side))]);
  return makeMove(ctx, {
    methodId: "alchemy-roll",
    title: `${label} on a white jewel`,
    next,
    steps: [
      step({ do: "Orb of Alchemy on the white jewel.", why: "Normal → rare with four random mods: two prefixes and two suffixes, a rare jewel's maximum.", sources: sources("kb-currency"), mats: [mat("alch")] }),
      nextBase(label, "white jewel", attemptsOf(e), `Rare, with ${label} on it.`),
    ],
    uses: [useOf(mat("alch"), attemptsOf(e))],
    bases: failuresOf(e),
    odds: e,
    grade: "vp",
    checks: [{ state, rules: ["alchemy"] }],
  });
}

/**
 * One Exalted Orb per base: a miss starts the plan over instead of paying an Annulment that may take
 * a good mod too. Only while a restart can be cheap (mayStartOver).
 */
function slamOnce(state: PlanState, ctx: PlanCtx): Move[] {
  if (state.rarity !== "Rare" || !mayStartOver(ctx, state)) return [];
  const out: Move[] = [];
  for (const side of SIDES) {
    if (openOf(ctx, state, side) < 1) continue;
    const idx = ctx.targets.filter((t) => t.source === "natural" && t.side === side && !t.fractured && aimable(ctx, state, t)).map((t) => t.idx);
    if (idx.length === 0) continue;
    for (const tier of EXALT_TIERS.filter((t) => usableTier(ctx, t))) out.push(...slamOnceMoves(state, ctx, side, idx, tier));
  }
  return out;
}

function slamOnceMoves(state: PlanState, ctx: PlanCtx, side: AffixSide, idx: readonly number[], tier: CurrencyTier): Move[] {
  const steer = openOf(ctx, state, otherSide(side)) > 0 || anyJunkCount(state) > 0;
  const omen = sideOmen(side, "Exaltation");
  const mats = [...(steer ? [mat(omen.key)] : []), mat(tier.key)];
  const junkAfter = state.affixes.filter((a) => isJunk(a) && a.kind !== "desecrated" && (a.side === side || a.side === "any")).length;
  const odds = addOdds(ctx, state, { sides: [side], floor: tier.floor, catalyst: null, quality: 0, junkAfter }, idx);
  return idx.flatMap((i) => {
    const p = odds.p.get(i) ?? 0;
    if (p <= 0 || p >= 1 - 1e-9) return [];
    const e = odds.estimate(i);
    const label = targetText(ctx.targets[i]!.text);
    return makeMove(ctx, {
      methodId: `slam-once-${side}-${tier.rule}`,
      title: `One slam for ${label}`,
      next: withLanded(ctx, state, i, "explicit"),
      steps: [
        step({ do: `${mats.map((m) => m.label).join(" + ")} → a ${side}, once.`, why: `${steer ? `The omen forces a ${side}` : `Only a ${side} slot is open`}${tier.floor ? `; the ${tier.floor} floor keeps lower tiers out` : ""}.`, sources: steer ? sources("kb-omens") : [], mats }),
        startOver(label, attemptsOf(e), `${label} (or a better tier) is on the item.`, undefined, keepText(label, alsoWanted(ctx, odds, i))),
      ],
      uses: mats.map(once),
      restartP: p,
      odds: e,
      grade: "vp",
      checks: [{ state, rules: [steer ? omen.rule : tier.rule, tier.rule] }],
    }) ?? [];
  });
}

export const ROLL_METHODS: readonly Method[] = [
  { id: "base-roll", order: 9, moves: baseRoll },
  { id: "alchemy-roll", order: 9, moves: alchemyRoll },
  { id: "slam-once", order: 71, moves: slamOnce },
];
