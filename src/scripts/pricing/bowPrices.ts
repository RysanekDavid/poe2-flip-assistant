import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

/**
 * Physical-bow price measurement (manual, network, read-only, anonymous).
 *   npm run prices:bow -- measure --out <folder> --searches rare-450,warmonger-white-82 [--league "<name>"] [--materials id,id]
 *   npm run prices:bow -- follow  --out <folder>
 * The output folder must be outside the repository: it holds raw listings.
 *
 * The environment is set here, before anything reads it: no .env file is loaded, no cookie exists,
 * and the database is a separate file in the output folder.
 */
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string" },
    league: { type: "string", default: "Conquerors of Wraeclast" },
    searches: { type: "string", default: "" },
    materials: { type: "string", default: "" },
  },
});

const listOf = (s: string): string[] => s.split(",").map((x) => x.trim()).filter((x) => x !== "");

function outFolder(): string {
  if (values.out == null) throw new Error("--out <folder> is required");
  const out = resolve(values.out);
  if (out.toLowerCase().startsWith(resolve(".").toLowerCase())) throw new Error(`${out} is inside the repository; raw listings must stay out of it`);
  return out;
}

async function main(): Promise<void> {
  const out = outFolder();
  process.env.APP_DISABLE_DOTENV = "1";
  process.env.POESESSID = "";
  process.env.OWNER_NAME = "measurement";
  process.env.OWNER_PASSWORD = randomBytes(24).toString("hex");
  process.env.DB_PATH = resolve(out, "price-service.db");
  process.env.CX_BACKFILL_HOURS = "12";
  const { openRawStore } = await import("./rawStore");
  const store = openRawStore(out);
  const mode = positionals[0];
  if (mode === "measure") {
    const { measure, pickPlan } = await import("./measure");
    return measure(store, values.league, pickPlan(listOf(values.searches)), listOf(values.materials));
  }
  if (mode === "follow") {
    const { follow } = await import("./follow");
    return follow(store);
  }
  throw new Error(`mode must be measure or follow, got ${mode ?? "nothing"}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
