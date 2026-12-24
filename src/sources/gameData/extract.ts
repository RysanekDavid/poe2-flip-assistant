import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { slimDataSchema, type SlimData } from "./slim";

const run = promisify(execFile);
const SCRIPT = join("src", "scripts", "gameData", "extractSlim.ts");
const TIMEOUT_MS = 10 * 60_000;
const MAX_OUTPUT_BYTES = 64 * 1_048_576;

/** Run the extractor in its own Node process; its memory is returned to the OS when it exits. */
export async function extractSlim(args: readonly string[]): Promise<SlimData> {
  const { stdout } = await run(process.execPath, ["--import", "tsx", SCRIPT, ...args], {
    cwd: process.cwd(),
    timeout: TIMEOUT_MS,
    maxBuffer: MAX_OUTPUT_BYTES,
  });
  // the env loader may log warnings to stdout before the JSON document
  const start = stdout.indexOf('{"schemaVersion"');
  if (start < 0) throw new Error(`game data extractor printed no document: ${stdout.slice(0, 200)}`);
  return slimDataSchema.parse(JSON.parse(stdout.slice(start)));
}
