import type { HeartbeatRow } from "../db/heartbeatQueries";
import type { CraftScanner, ScannerState } from "../lib/craftScannerContract";
import { staleAfterSec, type SubsystemName } from "./subsystems";

/**
 * The craft scanner's health, read back from its heartbeats. The poller and the web server are
 * separate processes, so the heartbeat table is the only thing the web can know about a scan.
 */

/** The seeded owner: craft scans run under this one shared cookie. */
export const CRAFT_SCAN_OWNER = { id: 1, role: "owner" } as const;

export const NO_OWNER_CRED_ERROR = "no owner POESESSID — save one in Settings so the craft scanner can price recipes";
/** Prefix of the heartbeat error for a 403; the status below recognises it. */
export const CRED_REJECTED_ERROR = "POESESSID rejected (403)";

const CRAFT_HEARTBEATS: ReadonlySet<string> = new Set<SubsystemName>(["craft-margin", "craft-sweep"]);
// A manual sweep holds the ticks back while it walks every recipe through the shared trade2 pace,
// so only a silence far longer than any sweep counts as a stopped poller.
const MIN_STALE_SEC = 60 * 60;

interface Run {
  at: string;
  error: string | null;
}

/** The newest run across the tick and the manual sweep; ISO stamps order lexicographically. */
function latestRun(rows: readonly HeartbeatRow[]): Run | null {
  let latest: Run | null = null;
  const consider = (at: string | null, error: string | null): void => {
    if (at != null && (latest === null || at > latest.at)) latest = { at, error };
  };
  for (const row of rows) {
    if (!CRAFT_HEARTBEATS.has(row.name)) continue;
    consider(row.last_ok_at, null);
    consider(row.last_error_at, row.last_error);
  }
  return latest;
}

export interface ScannerContext {
  enabled: boolean;
  hasOwnerCred: boolean; // read now, so a removed or newly saved cookie shows before the next tick
  intervalMin: number;
  nowMs: number;
}

function stateOf(run: Run | null, ctx: ScannerContext): ScannerState {
  if (!ctx.enabled) return "disabled";
  if (!ctx.hasOwnerCred) return "no-cred";
  return run?.error?.startsWith(CRED_REJECTED_ERROR) ? "auth-failed" : "running";
}

export function craftScannerStatus(rows: readonly HeartbeatRow[], ctx: ScannerContext): CraftScanner {
  const run = latestRun(rows);
  const staleSec = Math.max(staleAfterSec(ctx.intervalMin * 60), MIN_STALE_SEC);
  return {
    state: stateOf(run, ctx),
    lastTickAt: run?.at ?? null,
    lastError: run?.error ?? null,
    stale: run != null && ctx.nowMs - Date.parse(run.at) > staleSec * 1000,
  };
}
