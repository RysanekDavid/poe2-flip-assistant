import type { PlanDocument } from "../engine/planDocument";

/**
 * Only what is written for players leaves the server or enters the repository: the engine's own notes
 * quote where it learned things, shares of players and names included.
 */
export function forPlayers(doc: PlanDocument): PlanDocument {
  const odds = { ...doc.odds, source: "community table" };
  if (!doc.remarks) return { ...doc, odds, notes: [] };
  return { ...doc, odds, notes: [], assumptions: [], leftOut: [], remarks: doc.remarks.filter((r) => r.audience === "player") };
}
