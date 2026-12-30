/*
 * Download the game art the app shows: every equipment base (base-art.json) and every item of the
 * entity catalog (currency, omens, essences, runes, uniques…). Each picture is fetched once from
 * poe2db's CDN as webp into public/item-art; existing files are kept, so a stopped run continues and
 * a re-run only fetches new art. Offline tool, never run at deploy time; commit the files it writes.
 * Run: npm run sync:item-art (needs DATA_SOURCE_CONTACT, see AGENTS.md "Request headers").
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { config } from "../config/env";
import { loadEntityCatalog } from "../core/entities/load";
import { artFile, artPathOf } from "../lib/gameArt";
import { buildBaseArt } from "./baseArt";

const ART_DIR = join(process.cwd(), "public", "item-art");
const CDN = "https://cdn.poe2db.tw/image/Art/";
const DELAY_MS = 200;
// an icon is a few KB; anything far larger is not the picture we asked for
const MAX_BYTES = 256 * 1024;
/** This many refusals in a row is the CDN turning us away, not missing files. */
const MAX_REFUSALS = 15;

const fileFor = (artPath: string): string => join(ART_DIR, ...artFile(artPath).split("/"));

/** The tool plus the operator contact (AGENTS.md: identify honestly); no contact, no request. */
function userAgent(): string {
  const contact = config.dataSourceContact.trim();
  if (!contact) throw new Error("DATA_SOURCE_CONTACT is required to download item art: set it to an operator or website address");
  return `poe2-coach-asset-sync/1.0 one-time item art download (+${contact})`;
}

function wantedPaths(): string[] {
  const fromCatalog = loadEntityCatalog().entities.flatMap((e) => {
    const path = e.icon_url === null ? null : artPathOf(e.icon_url);
    return path === null ? [] : [path];
  });
  return [...new Set([...buildBaseArt().paths, ...fromCatalog])];
}

/** "missing" when the CDN has no such file (it answers 403 or 404): the app then uses the remote icon. */
async function download(artPath: string, ua: string): Promise<"saved" | "missing"> {
  const url = `${CDN}${artPath.split("/").map(encodeURIComponent).join("/")}.webp`;
  const res = await fetch(url, { headers: { "User-Agent": ua }, signal: AbortSignal.timeout(30_000) });
  if (res.status === 403 || res.status === 404) return "missing";
  if (!res.ok) throw new Error(`item art fetch failed: ${url} → HTTP ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("image/webp")) throw new Error(`item art ${url} is ${type || "untyped"}, not webp`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new Error(`item art ${url} is ${bytes.length} bytes`);
  const file = fileFor(artPath);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
  return "saved";
}

async function main(): Promise<void> {
  const wanted = wantedPaths();
  const pending = wanted.filter((p) => !existsSync(fileFor(p)));
  console.log(`[item-art] ${wanted.length} pictures, ${pending.length} to download`);
  const ua = pending.length > 0 ? userAgent() : "";
  const missing: string[] = [];
  let refusedInARow = 0;
  for (const [i, path] of pending.entries()) {
    const result = await download(path, ua);
    refusedInARow = result === "missing" ? refusedInARow + 1 : 0;
    if (result === "missing") missing.push(path);
    if (refusedInARow >= MAX_REFUSALS) throw new Error(`${MAX_REFUSALS} refusals in a row, last ${path}: stopping`);
    if ((i + 1) % 100 === 0) console.log(`[item-art] ${i + 1} / ${pending.length}`);
    await new Promise((r) => setTimeout(r, DELAY_MS));
  }
  console.log(`[item-art] done: ${pending.length - missing.length} saved, ${missing.length} not on the CDN`);
  if (missing.length > 0) console.warn(`  ${missing.join("\n  ")}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
