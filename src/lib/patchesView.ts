import type { MirrorPage } from "../db/patchMirrorQueries";
import type { PatchDetailRow, PatchListRow } from "../db/patchSummaryQueries";
import { movedPatchUrlSchema } from "../sources/patchNotes/contracts";
import { patchSummarySchema, type PatchSummary } from "../sources/patchNotes/summaryContract";
import { groupCards } from "./patchCards";
import type { PatchCardData, PatchDetail, PatchListItem, PatchSummaryState } from "./patchesContract";
import { hotfixLabels } from "./patchVersions";

/** Rows → /api/patches items. Server-only (reads DB row types); pure. */

const STORED_SUMMARY_BROKEN = "stored summary no longer matches the summary schema";

/** A stored summary that stopped parsing is reported, never silently dropped. */
function parseStoredSummary(row: PatchListRow): { data: PatchSummary | null; broken: boolean } {
  if (row.summaryJson == null) return { data: null, broken: false };
  const parsed = patchSummarySchema.safeParse(JSON.parse(row.summaryJson));
  if (parsed.success) return { data: parsed.data, broken: false };
  console.error(`[patches] thread ${row.threadId}: ${STORED_SUMMARY_BROKEN}`);
  return { data: null, broken: true };
}

function summaryState(row: PatchListRow, isOwner: boolean): PatchSummaryState | null {
  if (row.summaryStatus == null) return null;
  const { data, broken } = parseStoredSummary(row);
  // Coach/HTTP detail is operator information; members only need to know it failed.
  const detail = broken ? STORED_SUMMARY_BROKEN : row.lastError;
  return {
    status: row.summaryStatus,
    truncated: row.truncated,
    data,
    error: isOwner ? detail : null,
  };
}

const textSourceOf = (row: PatchListRow): PatchListItem["textSource"] => {
  if (row.textParser === null) return null;
  return row.textParser === "owner-paste" || row.textParser === "poe2db" ? row.textParser : "forum";
};

export function toPatchListItem(row: PatchListRow, isOwner: boolean): PatchListItem {
  return {
    threadId: row.threadId,
    title: row.title,
    versionText: row.versionText,
    publishedAt: row.publishedAt,
    publishedText: row.publishedText,
    sourceUrl: row.sourceUrl,
    bodyValid: row.bodyValid,
    textSource: textSourceOf(row),
    textUrl: row.textUrl,
    publishedApproximate: row.dateApproximate,
    // Re-validated on the way out: a stored value that is not a trusted link is a defect, never rendered.
    movedUrl: row.movedUrl == null ? null : movedPatchUrlSchema.parse(row.movedUrl),
    // internal status: members have nothing to do with it
    review: isOwner ? row.disposition : null,
    summary: summaryState(row, isOwner),
  };
}

export interface CardSources {
  rows: PatchListRow[];
  bodyTexts: (threadIds: number[]) => Map<number, string>;
  mirrors: MirrorPage[];
}

/** One page of version cards; null when `before` names no card. */
export function toPatchCards(
  sources: CardSources,
  page: { limit: number; before: string | null },
  isOwner: boolean,
): { cards: PatchCardData[]; nextBefore: string | null } | null {
  const groups = groupCards(sources.rows);
  const start = page.before === null ? 0 : groups.findIndex((group) => group.key === page.before) + 1;
  if (page.before !== null && start === 0) return null;
  const shown = groups.slice(start, start + page.limit);
  const texts = sources.bodyTexts(shown.map((group) => group.main.threadId));
  const cards = shown.map((group): PatchCardData => {
    const mirror = sources.mirrors.find((m) => m.version === group.version);
    const lines = (texts.get(group.main.threadId) ?? "").split(/\r?\n/);
    const hotfixes = hotfixLabels(group.version, lines);
    const has = new Set(hotfixes.map((label) => label.toLowerCase()));
    return {
      key: group.key,
      version: group.version,
      main: toPatchListItem(group.main, isOwner),
      related: group.related.map((row) => toPatchListItem(row, isOwner)),
      hotfixes,
      newerOnWiki: (mirror?.hotfixes ?? []).filter((label) => !has.has(label.toLowerCase())),
      wikiUrl: mirror?.url ?? null,
    };
  });
  return { cards, nextBefore: start + page.limit < groups.length ? shown.at(-1)!.key : null };
}

export function toPatchDetail(row: PatchDetailRow, isOwner: boolean): PatchDetail {
  return { ...toPatchListItem(row, isOwner), headings: row.headings, listItems: row.listItems, bodyText: row.bodyText };
}
