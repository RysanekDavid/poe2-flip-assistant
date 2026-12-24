import { config } from "../../config/env";
import { withHeartbeat } from "../../core/heartbeat";
import { checkGameData, type GameDataCheck } from "./check";
import { extractSlim } from "./extract";
import { fetchRepoeVersion } from "./repoeClient";

function describeCheck({ version, recorded }: GameDataCheck): string {
  if (!recorded) return `up to date at ${version}`;
  return `${recorded.previousVersion} -> ${version}: ${recorded.changes} changes${recorded.alerted ? ", alerted" : ""}`;
}

async function checkOnce(): Promise<void> {
  try {
    const result = await withHeartbeat("game-data", "", () => checkGameData({
      fetchVersion: () => fetchRepoeVersion(config.dataSourceContact),
      extractCommitted: () => extractSlim(["--committed"]),
      extractRemote: (version) => extractSlim(["--remote", version]),
    }));
    console.log(`[game-data] ${describeCheck(result)}`);
  } catch (error: unknown) {
    console.error("[game-data] check failed:", error instanceof Error ? error.message : error);
  }
}

export function startGameDataWatcher(): (() => void) | null {
  if (!config.gameData.enabled) {
    console.log("[game-data] watcher disabled");
    return null;
  }
  let running = false;
  const run = (): void => {
    if (running) {
      console.warn("[game-data] check skipped because the previous one is still running");
      return;
    }
    running = true;
    void checkOnce().finally(() => {
      running = false;
    });
  };
  console.log(`[game-data] checking the game data version every ${config.gameData.intervalMin}m`);
  run();
  const timer = setInterval(run, config.gameData.intervalMin * 60_000);
  return () => clearInterval(timer);
}
