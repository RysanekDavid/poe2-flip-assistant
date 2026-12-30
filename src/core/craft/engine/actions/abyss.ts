import type { AffixSide } from "../../../tools/craftmoves/catalog";
import { ANCIENT_FLOOR, GNAWED_MAX_ILVL, LICH_MIN_ILVL } from "../ruleOptions";
import { addSlot, desecratedCount, isFull, isUnrevealed, modToken, openOn, openSides, removable, removeSlot, SIDES, slotInfo, unrevealedToken, type SlotRef } from "../state";
import type { BoneTier, EngineAction, EngineState, Lich } from "../types";
import { action, ifPossible, removeEvenly, SIDE_OMENS, then, use, type ActionCtx, type Generator, type Outcome } from "./kit";

/** Desecration: the bone, its omens, and the reveal at the Well of Souls (KB §5). */

const BONES: ReadonlyArray<{ tier: BoneTier; id: string; label: string; minIlvl: number; maxIlvl: number }> = [
  { tier: "g", id: "gnawed-jawbone", label: "Gnawed Jawbone", minIlvl: 1, maxIlvl: GNAWED_MAX_ILVL },
  { tier: "p", id: "preserved-jawbone", label: "Preserved Jawbone", minIlvl: 1, maxIlvl: 100 },
  { tier: "a", id: "ancient-jawbone", label: "Ancient Jawbone", minIlvl: ANCIENT_FLOOR, maxIlvl: 100 },
];

const LICH_OMENS: ReadonlyArray<{ lich: Lich; id: string; label: string }> = [
  { lich: "amanamu", id: "omen-of-the-liege", label: "Omen of the Liege" },
  { lich: "kurgal", id: "omen-of-the-blackblooded", label: "Omen of the Blackblooded" },
  { lich: "ulaman", id: "omen-of-the-sovereign", label: "Omen of the Sovereign" },
];

/** Where the unrevealed mod lands. A full item first loses a random mod, and the bone takes its slot. */
function desecrate(s: EngineState, side: AffixSide | null, token: string): Outcome[] {
  if (isFull(s)) {
    const refs = removable(s, side ?? undefined);
    return refs.length === 0 ? [] : then(removeEvenly(s, refs), (x) => [{ p: 1, state: addSlot(x, openSides(x)[0]!, token) }]);
  }
  const sides = side ? [side].filter((x) => openOn(s, x) > 0) : openSides(s);
  return sides.map((x) => ({ p: 1 / sides.length, state: addSlot(s, x, token) }));
}

const bone: Generator = (ctx, s) => {
  if (s.rarity !== "R" || desecratedCount(s) > 0) return [];
  const { ilvl } = ctx.target.spec;
  const bothPossible = isFull(s) ? SIDES.every((x) => removable(s, x).length > 0) : openSides(s).length === 2;
  const steer = [{ key: null, side: null }, ...(bothPossible ? SIDE_OMENS : [])];
  return BONES.filter((b) => ilvl >= b.minIlvl && ilvl <= b.maxIlvl).flatMap((b) =>
    steer.flatMap((o) => {
      const landing = o.side ? [o.side] : isFull(s) ? SIDES.filter((x) => removable(s, x).length > 0) : openSides(s);
      const liches = b.tier === "g" || ilvl < LICH_MIN_ILVL ? [] : LICH_OMENS.filter((l) => landing.some((x) => ctx.pool.lichHasWanted(s, x, l.lich)));
      return [null, ...liches].flatMap((l): EngineAction[] => {
        const omens = [...(o.key ? [use(`omen-of-${o.key}-necromancy`, `Omen of ${o.key === "dextral" ? "Dextral" : "Sinistral"} Necromancy`)] : []), ...(l ? [use(l.id, l.label)] : [])];
        const id = `bone.${b.tier}${o.key ? `+${o.key}` : ""}${l ? `+${l.lich}` : ""}`;
        return ifPossible("bone", id, b.label, [use(b.id, b.label), ...omens], desecrate(s, o.side, unrevealedToken(b.tier, l?.lich ?? null)));
      });
    }),
  );
};

const reveal: Generator = (ctx, s) => {
  const ref = SIDES.flatMap((side) => s[side].tokens.map((token, index): SlotRef => ({ side, index, token }))).find((r) => isUnrevealed(r.token));
  if (!ref) return [];
  const i = slotInfo(ref.token);
  if (i.kind !== "unrevealed") throw new Error(`craft engine: ${ref.token} is not unrevealed`);
  const rest = removeSlot(s, ref);
  const offer = ctx.pool.offer(rest, ref.side, i.bone === "a" ? ANCIENT_FLOOR : 0, i.lich, i.bone !== "g");
  const options = offer.classes.map((c) => addSlot(rest, ref.side, modToken(c, { desecrated: true })));
  const echoes = [use("omen-of-abyssal-echoes", "Omen of Abyssal Echoes")];
  const offered = (id: string, materials: EngineAction["materials"], reroll: EngineAction["materials"] | null): EngineAction =>
    action("reveal", id, "Reveal at the Well of Souls", materials, { kind: "offered", options, sets: offer.sets, reroll });
  if (ctx.rules.echoes === "on-reroll") return [offered("reveal", [], echoes)];
  // the omen is gone either way, so whether to risk it is decided before the options show
  return [offered("reveal", [], null), offered("reveal.echoes", echoes, [])];
};

export const ABYSS_ACTIONS: Generator = (ctx: ActionCtx, s: EngineState) => [...bone(ctx, s), ...reveal(ctx, s)];
