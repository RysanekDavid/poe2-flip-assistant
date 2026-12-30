import type { PlanDocument } from "../../../core/craft/engine/planDocument";

const ODDS_TABLE_URL = "https://docs.google.com/spreadsheets/d/1QSAu0A-ZKcHFlQ5QCcUJSMb0ebXq1nxpGRUVgHXVjW8";

/** Said wherever chances are shown: whose numbers they rest on, and that none is the game's own. */
export function OddsNote({ doc }: { doc: PlanDocument }) {
  const bows = doc.itemClass === "Bows" ? " How rare the top % physical damage tier is on bows matches recorded crafts; the other bow mods are unproven." : "";
  return (
    <p className="text-xs text-neutral-400">
      Odds come from{" "}
      <a href={ODDS_TABLE_URL} target="_blank" rel="noreferrer" className="underline decoration-neutral-600 underline-offset-2 hover:text-neutral-200">
        the community table by Krakenbul (Prohibited Library)
      </a>{" "}
      for patch {doc.odds.patch} and are only partly verified.{bows}
    </p>
  );
}
