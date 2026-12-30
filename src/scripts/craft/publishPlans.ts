import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { SHIPPED_PLANS_DIR } from "../../config/env";
import { readPlanFolder } from "../../core/craft/plans/planFolder";
import { forPlayers } from "../../core/craft/plans/playerText";

/**
 * Puts solved plans into the app: npm run craft:publish-plans -- --from <folder>
 * The shipped set is replaced by the folder's. Only the text meant for players goes in; the modifier
 * weights are not part of a plan document and stay outside the repository.
 */
function main(): void {
  const { values } = parseArgs({ options: { from: { type: "string" } } });
  if (!values.from) throw new Error("--from <folder with solved plans> is required");
  const from = readPlanFolder(resolve(values.from));
  if (from.state !== "ready" || from.plans.length === 0) throw new Error(`no plan in ${values.from}`);
  if (from.broken.length > 0) throw new Error(`not whole plans: ${from.broken.map((b) => `${b.file} ${b.reason}`).join(", ")}`);
  mkdirSync(SHIPPED_PLANS_DIR, { recursive: true });
  for (const old of readdirSync(SHIPPED_PLANS_DIR).filter((f) => f.endsWith(".json.gz"))) rmSync(join(SHIPPED_PLANS_DIR, old));
  from.plans.forEach((plan, i) => {
    const file = `${from.files[i]!.replace(/\.json(\.gz)?$/i, "")}.json.gz`;
    const packed = gzipSync(JSON.stringify(forPlayers(plan)), { level: 9 });
    writeFileSync(join(SHIPPED_PLANS_DIR, file), packed);
    console.log(`${file}: ${plan.title}, ${Math.round(packed.length / 1024)} kB, solved ${plan.createdAt}`);
  });
}

main();
