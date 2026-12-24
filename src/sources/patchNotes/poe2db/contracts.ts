/*
 * poe2db.tw mirrors the official patch notes per version, hotfix sections included. It is the only
 * automatic source of that text: GGG's forum holds a pointer to a site whose terms forbid bots.
 * robots.txt (checked 2026-12-24) only disallows "/*\/marked" and "/*\/markdown_history"; wiki
 * content is CC BY-NC-SA 3.0, so every card built from it names and links the page.
 */
export const POE2DB_SOURCE_ID = "poe2db_patch_mirror" as const;
export const POE2DB_PARSER_NAME = "poe2db" as const;
export const POE2DB_PARSER_VERSION = "1" as const;
export const POE2DB_VALIDATION_POLICY = "poe2db-notes:v1" as const;
export const POE2DB_LICENSE_URL = "https://creativecommons.org/licenses/by-nc-sa/3.0/" as const;

/**
 * Versions released before this source existed, with the day each came out (public patch trackers,
 * UTC; 1.0.0 is the date of GGG's own forum post 4023062). The first run stores them silently.
 * Later versions carry no date on the page, so they are dated by detection and shown as approximate.
 */
export const POE2DB_KNOWN_VERSIONS: ReadonlyMap<string, string> = new Map([
  ["1.0.0", "2026-12-08"],
  ["1.0.0b", "2026-12-14"],
  ["1.0.0c", "2026-12-17"],
  ["1.0.1", "2026-12-23"],
]);

/** The URL is case-sensitive and spells the hotfix letter in upper case: Version_1.0.0C. */
export function poe2dbPageUrl(version: string): string {
  return `https://poe2db.tw/us/Version_${version.toUpperCase()}`;
}
