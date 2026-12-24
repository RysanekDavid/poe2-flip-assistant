/*
 * Child process of the game data watcher: prints one version's slim data as JSON on stdout. It runs
 * apart from the poller so the ~60 MB of RePoE exports is freed the moment it exits.
 *
 *   extractSlim.ts --committed          the snapshot shipped with this release (no network)
 *   extractSlim.ts --remote <version>   the exports RePoE currently serves
 */
import { config } from "../../config/env";
import { fetchRepoeExports } from "../../sources/gameData/repoeClient";
import type { SlimData } from "../../sources/gameData/slim";
import { loadSnapshot, parseSnapshotShape, RepoeSchema } from "../repoe/snapshot";
import { normalizeRepoe } from "./normalize";

async function extract(argv: readonly string[]): Promise<SlimData> {
  const [mode, version] = argv;
  if (mode === "--committed") {
    const snapshot = loadSnapshot();
    return normalizeRepoe(snapshot.repoe, snapshot.manifest.repoe_version);
  }
  if (mode === "--remote" && version) {
    const sources = await fetchRepoeExports(config.dataSourceContact);
    return normalizeRepoe(parseSnapshotShape(RepoeSchema, { sources }, "RePoE exports").sources, version);
  }
  throw new Error("usage: extractSlim.ts --committed | --remote <version>");
}

extract(process.argv.slice(2))
  .then((slim) => {
    process.stdout.write(JSON.stringify(slim));
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
