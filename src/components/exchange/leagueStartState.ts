import type { LeagueStartResponse } from "../../lib/leagueStartContract";

/** What the Flips page shows about the league start: the full panel, one line, or nothing. */
export type LeagueStartState = { kind: "panel" } | { kind: "line"; text: string } | { kind: "none" };

/**
 * The panel in a league's first days. An unknown start is said in one line, because a player in a
 * fresh league would otherwise miss the panel without a reason. A permanent league has no start and
 * an older league is past it: nothing to act on, so nothing is shown.
 */
export function leagueStartState(d: Pick<LeagueStartResponse, "active" | "permanent" | "startHour" | "baseLeague" | "curveDays">): LeagueStartState {
  if (d.active) return { kind: "panel" };
  if (d.permanent || d.startHour !== null) return { kind: "none" };
  return {
    kind: "line",
    text: `League start: we do not know yet when ${d.baseLeague} started, so the price advice for a league's first ${d.curveDays} days is off.`,
  };
}
