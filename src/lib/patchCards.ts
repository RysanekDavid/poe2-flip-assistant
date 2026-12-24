import { parseForumDateUtc } from "../core/patchImpact/patchTime";
import { compareVersions, normalizeVersion } from "./patchVersions";

/** Official patch rows → one group per version, newest version first. Pure. */

export interface CardRow {
  threadId: number;
  sourceOrder: number;
  title: string;
  versionText: string;
  publishedAt: string | null;
  publishedText: string;
  bodyValid: boolean;
}

export interface CardGroup<T extends CardRow> {
  /** The version ("1.0.0c"), or "thread-<id>" for a thread whose title carries none. */
  key: string;
  version: string;
  /** The row whose notes the card shows. */
  main: T;
  /** Other threads of the version (forum hotfix posts), newest first. */
  related: T[];
}

const dateOf = (row: CardRow): number | null => parseForumDateUtc(row.publishedAt ?? row.publishedText);

/** The main notes beat hotfix threads; among equals a stored text beats a bare pointer. */
function mainRank(row: CardRow): number {
  return (/hotfix/i.test(row.title) ? 2 : 0) + (row.bodyValid ? 0 : 1);
}

function toGroup<T extends CardRow>(key: string, rows: T[]): CardGroup<T> {
  const [main, ...related] = [...rows].sort((a, b) => mainRank(a) - mainRank(b) || a.sourceOrder - b.sourceOrder);
  return { key, version: normalizeVersion(main!.versionText) ?? main!.versionText, main: main!, related: related.sort((a, b) => b.sourceOrder - a.sourceOrder) };
}

/**
 * Sorted by version, never by thread id: notes stored late must still sit where the version
 * belongs. A thread without a version goes before the first card it is newer than.
 */
export function groupCards<T extends CardRow>(rows: readonly T[]): CardGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const row of rows) {
    const key = normalizeVersion(row.versionText) ?? `thread-${row.threadId}`;
    byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }
  const versioned: CardGroup<T>[] = [];
  const unversioned: CardGroup<T>[] = [];
  for (const [key, group] of byKey) (normalizeVersion(key) === null ? unversioned : versioned).push(toGroup(key, group));
  const out = versioned.sort((a, b) => compareVersions(b.key, a.key));
  for (const group of unversioned.sort((a, b) => (dateOf(a.main) ?? 0) - (dateOf(b.main) ?? 0))) {
    const at = dateOf(group.main);
    const index = at === null ? -1 : out.findIndex((other) => (dateOf(other.main) ?? Infinity) < at);
    if (index < 0) out.push(group);
    else out.splice(index, 0, group);
  }
  return out;
}
