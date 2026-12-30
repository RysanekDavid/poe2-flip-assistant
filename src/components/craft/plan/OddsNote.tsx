import type { PlanDocument } from "../../../core/craft/engine/planDocument";

/** Said wherever chances are shown: none of them is the game's own number. */
export function OddsNote({ doc }: { doc: PlanDocument }) {
  const bows = doc.itemClass === "Bows" ? " How rare the top % physical damage tier is on bows matches recorded crafts; the other bow mods are unproven." : "";
  return (
    <p className="text-xs text-neutral-400">
      Odds come from a community table for patch {doc.odds.patch} and are only partly verified.{bows}
    </p>
  );
}
