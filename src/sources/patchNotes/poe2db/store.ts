import { createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { upsertMirrorPage, type MirrorPage } from "../../../db/patchMirrorQueries";
import { sectionsOf } from "../../../lib/patchVersions";
import { notesTarget, setAnnounce, versionRows, writeNotes, type VersionRow } from "../notesStore";
import { firePatchAlert, PATCH_ALERT_MAX_CHARS } from "../patchAlert";
import {
  poe2dbPageUrl,
  POE2DB_KNOWN_VERSIONS,
  POE2DB_PARSER_NAME,
  POE2DB_PARSER_VERSION,
  POE2DB_SOURCE_ID,
  POE2DB_VALIDATION_POLICY,
} from "./contracts";
import type { Poe2dbNotes } from "./parser";

/*
 * What one parsed page changes: the version's text (unless the owner pasted it or GGG's forum has
 * it), the mirror's memory of the page, and at most one short alert for hotfixes added since last time.
 */

export interface PageValidators {
  etag: string | null;
  lastModified: string | null;
}

export interface StoreContext {
  /** Null until a first run has completed: nothing found before that is news. */
  baselined: boolean;
  previous: MirrorPage | undefined;
  now: Date;
}

/** "1.0.1 Hotfix", "1.0.1 HOTFIX" and "1.0.1 Hotfix 1" name the same hotfix. */
const hotfixKey = (label: string): string => label.toLowerCase().replace(/hotfix$/, "hotfix 1");

/** Lines of the named hotfixes, including the sub-sections under each heading. */
function hotfixLines(notes: Poe2dbNotes, labels: readonly string[]): string[] {
  const lines: string[] = [];
  let inside = false;
  for (const section of sectionsOf(notes.bodyText)) {
    if (section.heading !== null && notes.hotfixes.includes(section.heading)) inside = labels.includes(section.heading);
    if (inside) lines.push(...section.lines.map((line) => line.text));
  }
  return lines;
}

/** Message of a hotfix alert: the first changes of the new sections, whole lines only. */
export function hotfixAlertMessage(notes: Poe2dbNotes, labels: readonly string[]): string {
  const changes = hotfixLines(notes, labels);
  let message = `New in ${labels.join(", ")}:`;
  for (const change of changes) {
    const next = `${message}\n• ${change}`;
    if (next.length > PATCH_ALERT_MAX_CHARS) break;
    message = next;
  }
  return message;
}

function writeText(
  notes: Poe2dbNotes,
  target: VersionRow | null,
  publishedAt: string,
  validators: PageValidators,
  db: Database.Database,
  now: Date,
) {
  return writeNotes(target, {
    version: notes.version,
    title: notes.title,
    link: poe2dbPageUrl(notes.version),
    publishedAt,
    headings: notes.headings,
    listItems: notes.lines,
    bodyText: notes.bodyText,
    provenance: {
      sourceId: POE2DB_SOURCE_ID,
      parserName: POE2DB_PARSER_NAME,
      parserVersion: POE2DB_PARSER_VERSION,
      policy: POE2DB_VALIDATION_POLICY,
      artifactPath: "poe2db:official_patch.body_text",
      externalId: notes.version,
      ...validators,
    },
  }, db, now);
}

/** Publication instant: a stored row's date, else the known release day, else the moment we saw it. */
function publication(version: string, threadId: number | null, db: Database.Database, now: Date): { at: string; approximate: boolean } {
  const known = POE2DB_KNOWN_VERSIONS.get(version);
  const stored = threadId === null ? undefined : db.prepare("SELECT published_at AS at FROM official_patch WHERE thread_id = ?")
    .get(threadId) as { at: string | null } | undefined;
  if (stored?.at) return { at: stored.at, approximate: false };
  // noon UTC reads as the same calendar day in every player's time zone that matters
  if (known) return { at: `${known}T12:00:00.000Z`, approximate: false };
  return { at: now.toISOString(), approximate: true };
}

/** Returns true when the stored text changed. */
export function storeMirrorPage(
  notes: Poe2dbNotes,
  validators: PageValidators,
  context: StoreContext,
  db: Database.Database,
): boolean {
  const { previous, now } = context;
  return db.transaction(() => {
    const target = notesTarget(versionRows(notes.version, db));
    // owner-pasted and forum-posted text win over the mirror's
    const keepsOwnText = target?.source === "owner-paste" || target?.source === "forum";
    const date = publication(notes.version, target?.threadId ?? null, db, now);
    const written = keepsOwnText ? null : writeText(notes, target, date.at, validators, db, now);
    const threadId = written?.threadId ?? target!.threadId;
    if (written?.firstText) {
      setAnnounce(threadId, context.baselined && !POE2DB_KNOWN_VERSIONS.has(notes.version), db);
    }
    const added = previous ? notes.hotfixes.filter((label) => !previous.seenHotfixes.includes(hotfixKey(label))) : [];
    if (added.length > 0) {
      firePatchAlert({
        itemId: `patch:${threadId}`,
        versionText: notes.version,
        title: added.map((label) => label.slice(notes.version.length + 1)).join(", "),
        message: hotfixAlertMessage(notes, added),
        sourceUrl: poe2dbPageUrl(notes.version),
      }, db);
    }
    upsertMirrorPage({
      version: notes.version,
      threadId,
      url: poe2dbPageUrl(notes.version),
      ...validators,
      contentSha256: createHash("sha256").update(notes.bodyText).digest("hex"),
      parserVersion: POE2DB_PARSER_VERSION,
      hotfixes: notes.hotfixes,
      seenHotfixes: [...new Set([...(previous?.seenHotfixes ?? []), ...notes.hotfixes.map(hotfixKey)])],
      dateApproximate: previous?.dateApproximate ?? date.approximate,
    }, now.toISOString(), db);
    return written?.textChanged ?? false;
  })();
}
