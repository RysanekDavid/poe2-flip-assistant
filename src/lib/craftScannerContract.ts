/**
 * What GET /api/craft/margins says about the background scanner, and the player-facing reason
 * derived from it. Client-safe (no server imports): the panel's banner, its refresh button and the
 * POST guard must all give the same answer.
 */

export const SCANNER_STATES = ["running", "no-cred", "auth-failed", "disabled"] as const;
export type ScannerState = (typeof SCANNER_STATES)[number];

export interface CraftScanner {
  state: ScannerState;
  lastTickAt: string | null; // ISO; null = the poller has not recorded a scan yet
  lastError: string | null; // the latest run's error, null when the latest run succeeded
  stale: boolean; // no run for far longer than the cadence — the poller is stopped or stuck
}

/** Why recipes are not being re-priced, or null while the scanner works. */
export function scannerBlockedReason(s: CraftScanner): string | null {
  switch (s.state) {
    case "disabled":
      return "Recipe scanning is switched off on this server (CRAFT_MARGIN_ENABLED=false), so no new EV is computed.";
    case "no-cred":
      return "Recipes are not being priced: the owner has no POESESSID saved in Settings.";
    case "auth-failed":
      return "Recipes are not being priced: trade2 rejected the owner's POESESSID (403). Save a fresh one in Settings; the next scan picks it up.";
    case "running":
      return s.stale ? "Recipe scans have stopped: the poller has not run one for over an hour." : null;
  }
}
