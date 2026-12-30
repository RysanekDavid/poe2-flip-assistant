/*
 * Self-hosted game art. Every icon the app stores is one file under public/item-art, named after the
 * game's own art path, so the same file answers a poecdn URL (whose payload carries that path) and a
 * base name (through base-art.json). `npm run sync:item-art` downloads the files. Client-safe.
 */
import baseArt from "../data/poe2/base-art.json";

export const ITEM_ART_ROUTE = "/item-art";

const POECDN_PAYLOAD = /^https:\/\/web\.poecdn\.com\/gen\/image\/([A-Za-z0-9_\-=]+)\//;
const ART_PATH = /^[\w '&-]+(?:\/[\w '&-]+)+$/;

/** "2DItems/Rings/BreachRing" → "2ditems/rings/breachring.webp"; lower case so Windows and Linux agree. */
export function artFile(artPath: string): string {
  if (!ART_PATH.test(artPath)) throw new Error(`unexpected art path: ${artPath}`);
  return `${artPath.toLowerCase().replace(/[^a-z0-9/_-]+/g, "-")}.webp`;
}

/** The game art path inside a poecdn image URL; null for any other URL or an unreadable payload. */
export function artPathOf(url: string): string | null {
  const payload = POECDN_PAYLOAD.exec(url)?.[1];
  if (!payload) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    // not the payload shape we know: the caller keeps using the remote URL
    return null;
  }
  const spec: unknown = Array.isArray(parsed) ? parsed[2] : null;
  if (typeof spec !== "object" || spec === null || !("f" in spec) || typeof spec.f !== "string") return null;
  return ART_PATH.test(spec.f) ? spec.f : null;
}

/** The art path of a base type by its display name; null when the snapshot has no such base. */
export function basePathOf(baseName: string): string | null {
  const bases: Readonly<Record<string, number>> = baseArt.bases;
  const index = Object.hasOwn(bases, baseName) ? bases[baseName] : undefined;
  return index === undefined ? null : (baseArt.paths[index] ?? null);
}

const hosted = (artPath: string | null): string | null => (artPath === null ? null : `${ITEM_ART_ROUTE}/${artFile(artPath)}`);

/** Where to look for an item's picture, best first: our file for the base, our copy of `src`, `src` itself. */
export function artSources(src: string | null, baseName: string | null = null): string[] {
  const candidates = [baseName === null ? null : hosted(basePathOf(baseName)), src === null ? null : hosted(artPathOf(src)), src];
  return [...new Set(candidates.filter((c): c is string => c !== null && c !== ""))];
}
