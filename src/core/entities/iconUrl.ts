/*
 * One canonical icon URL per market item. poe.ninja serves newer leagues' icons from its own asset
 * host, which our CSP blocks and which does not carry the game's art path; the entity catalog's
 * poecdn URL does, and lib/gameArt.ts maps that to our own copy of the picture.
 */
import { artPathOf } from "../../lib/gameArt";
import { entityByExchangeId, loadEntityCatalog } from "./load";

const fileStem = (path: string): string => (path.split("/").at(-1) ?? "").replace(/\.\w+$/, "").toLowerCase();

let byStem: Map<string, string> | null = null;

/** Art file name → catalog icon URL, for market items the catalog lists only under another id. */
function catalogIconByStem(stem: string): string | null {
  if (byStem === null) {
    byStem = new Map();
    for (const { icon_url } of loadEntityCatalog().entities) {
      const path = icon_url === null ? null : artPathOf(icon_url);
      if (icon_url !== null && path !== null) byStem.set(fileStem(path), icon_url);
    }
  }
  return byStem.get(stem) ?? null;
}

/** poe.ninja's icon (a full URL, or a root-relative poecdn path) → a poecdn URL; null when no picture is known. */
export function marketIconUrl(exchangeId: string, image: string | null | undefined): string | null {
  const url = image ? new URL(image, "https://web.poecdn.com").href : null;
  if (url !== null && artPathOf(url) !== null) return url;
  return entityByExchangeId(exchangeId)?.icon_url ?? (url === null ? null : catalogIconByStem(fileStem(new URL(url).pathname)));
}
