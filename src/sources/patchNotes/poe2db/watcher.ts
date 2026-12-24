import { config } from "../../../config/env";
import { withHeartbeat } from "../../../core/heartbeat";
import { summarizeOnce } from "../watcher";
import { poe2dbProblem, syncPoe2dbNotes } from "./sync";

async function syncOnce(): Promise<void> {
  try {
    const result = await withHeartbeat("patch-mirror", "", () => syncPoe2dbNotes(), { problem: poe2dbProblem });
    const problem = poe2dbProblem(result);
    const summary = `${result.requests} request(s), updated ${result.changed.join(", ") || "nothing"}`;
    if (problem === null) console.log(`[patch-mirror] ${summary}`);
    else console.error(`[patch-mirror] ${problem} (${summary})`);
    // new text should not wait for the next forum check to be summarized; jobs are leased
    if (result.changed.length > 0 && config.patchNotes.enabled) await summarizeOnce();
  } catch (error: unknown) {
    console.error("[patch-mirror] sync failed:", error instanceof Error ? error.message : error);
  }
}

export function startPoe2dbWatcher(): (() => void) | null {
  if (!config.patchMirror.enabled) {
    console.log("[patch-mirror] watcher disabled");
    return null;
  }
  let running = false;
  const run = (): void => {
    if (running) {
      console.warn("[patch-mirror] sync skipped because the previous one is still running");
      return;
    }
    running = true;
    void syncOnce().finally(() => {
      running = false;
    });
  };
  console.log(`[patch-mirror] reading poe2db version pages every ${config.patchMirror.intervalMin}m`);
  run();
  const timer = setInterval(run, config.patchMirror.intervalMin * 60_000);
  return () => clearInterval(timer);
}
