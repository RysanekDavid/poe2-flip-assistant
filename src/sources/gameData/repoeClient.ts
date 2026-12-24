/*
 * The two RePoE reads of the update watcher: the small index page (every check) and, only for a
 * newer version, the exports the normaliser needs. Honest User-Agent with the operator contact.
 */
export const REPOE_ROOT = "https://repoe-fork.github.io/poe2";
export const REPOE_EXPORTS = ["mods", "base_items", "mods_by_base", "item_classes"] as const;

export type RepoeFetch = (url: string, init: RequestInit) => Promise<Response>;

async function get(url: string, contact: string, fetcher: RepoeFetch): Promise<Response> {
  if (!contact.trim()) throw new Error("DATA_SOURCE_CONTACT or POE_CONTACT is required for game data requests");
  const response = await fetcher(url, {
    headers: { "User-Agent": `poe2-coach/1.0 (contact: ${contact.trim()})` },
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`RePoE request ${url} failed with HTTP ${response.status}`);
  return response;
}

export async function fetchRepoeVersion(contact: string, fetcher: RepoeFetch = fetch): Promise<string> {
  const html = await (await get(`${REPOE_ROOT}/`, contact, fetcher)).text();
  const match = /PoE2 version\s+([^<\s]+)/i.exec(html);
  if (!match?.[1]) throw new Error("RePoE index did not expose a PoE2 version");
  return match[1];
}

export async function fetchRepoeExports(contact: string, fetcher: RepoeFetch = fetch): Promise<Record<string, unknown>> {
  const sources: Record<string, unknown> = {};
  // one at a time: each export is up to ~10 MB and this runs on a small server
  for (const name of REPOE_EXPORTS) {
    sources[name] = await (await get(`${REPOE_ROOT}/${name}.min.json`, contact, fetcher)).json();
  }
  return sources;
}
