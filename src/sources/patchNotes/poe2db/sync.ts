import type Database from "better-sqlite3";
import { config } from "../../../config/env";
import { getDb } from "../../../db/database";
import {
  mirrorPages,
  mirrorState,
  retryVersions,
  setRetry,
  touchMirrorPage,
  writeMirrorState,
  type MirrorPage,
  type MirrorState,
} from "../../../db/patchMirrorQueries";
import { compareVersions, nextCandidates } from "../../../lib/patchVersions";
import type { HttpFetcher } from "../client";
import { notesTarget, versionRows } from "../notesStore";
import { fetchPoe2dbPage, Poe2dbBlockedError } from "./client";
import { POE2DB_KNOWN_VERSIONS, POE2DB_PARSER_VERSION } from "./contracts";
import { parsePoe2dbPage } from "./parser";
import { storeMirrorPage } from "./store";

/*
 * One run: fetch the known versions not stored yet, re-read the newest one (hotfixes are appended
 * to its page), retry pages that could not be stored, then probe what could follow the newest and
 * keep going while a next version exists. Always a handful of requests, one at a time.
 */

export const MAX_REQUESTS_PER_RUN = 8;
const REQUEST_GAP_MS = 2_000;
const BASE_BACKOFF_MS = 60 * 60_000;
const MAX_BACKOFF_MS = 24 * 60 * 60_000;

export interface Poe2dbSyncOptions {
  db?: Database.Database;
  contact?: string;
  fetcher?: HttpFetcher;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
}

export interface Poe2dbSyncResult {
  requests: number;
  /** Versions whose stored text changed in this run. */
  changed: string[];
  errors: string[];
  /** Set while the site refuses us; no request is made until then. */
  blockedUntil: string | null;
}

interface Run {
  db: Database.Database;
  contact: string;
  fetcher: HttpFetcher | undefined;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  state: MirrorState;
  tried: Set<string>;
  result: Poe2dbSyncResult;
}

export function poe2dbProblem(result: Poe2dbSyncResult): string | null {
  if (result.blockedUntil !== null) return `blocked by poe2db, waiting until ${result.blockedUntil}: ${result.errors.join("; ")}`;
  return result.errors.length === 0 ? null : result.errors.join("; ");
}

export async function syncPoe2dbNotes(options: Poe2dbSyncOptions = {}): Promise<Poe2dbSyncResult> {
  const contact = (options.contact ?? config.dataSourceContact).trim();
  if (!contact) throw new Error("DATA_SOURCE_CONTACT or POE_CONTACT is required for poe2db requests");
  const db = options.db ?? getDb();
  const now = options.now ?? (() => new Date());
  const state = mirrorState(db);
  const run: Run = {
    db,
    contact,
    fetcher: options.fetcher,
    now,
    sleep: options.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms))),
    state,
    tried: new Set(),
    result: { requests: 0, changed: [], errors: [], blockedUntil: null },
  };
  if (state.blockedUntil !== null && Date.parse(state.blockedUntil) > now().getTime()) {
    run.result.blockedUntil = state.blockedUntil;
    run.result.errors.push("an earlier request was refused");
    return run.result;
  }
  try {
    await refreshKnown(run);
    await followChain(run);
  } catch (error: unknown) {
    if (!(error instanceof Poe2dbBlockedError)) throw error;
    return block(run, error);
  }
  const stored = mirrorPages(db).length > 0;
  writeMirrorState({ baselinedAt: state.baselinedAt ?? (stored ? now().toISOString() : null), blockedUntil: null, blockCount: 0 }, db);
  return run.result;
}

function block(run: Run, error: Poe2dbBlockedError): Poe2dbSyncResult {
  const count = run.state.blockCount + 1;
  const backoff = Math.min(BASE_BACKOFF_MS * 2 ** (count - 1), MAX_BACKOFF_MS);
  const until = new Date(run.now().getTime() + Math.max(backoff, error.retryAfterMs ?? 0)).toISOString();
  writeMirrorState({ baselinedAt: run.state.baselinedAt, blockedUntil: until, blockCount: count }, run.db);
  run.result.blockedUntil = until;
  run.result.errors.push(error.message);
  return run.result;
}

const newestOf = (pages: readonly MirrorPage[]): MirrorPage | undefined =>
  [...pages].sort((a, b) => compareVersions(b.version, a.version))[0];

/** Whether the version's main notes row has text; a forum hotfix thread's text does not count. */
const hasText = (version: string, db: Database.Database): boolean =>
  (notesTarget(versionRows(version, db))?.source ?? null) !== null;

/** Backfill in release order, then the newest page, then pages that still owe their text. */
async function refreshKnown(run: Run): Promise<void> {
  const pages = mirrorPages(run.db);
  const missing = [...POE2DB_KNOWN_VERSIONS.keys()].filter((v) => !pages.some((page) => page.version === v));
  const newest = newestOf(pages)?.version;
  for (const version of newest === undefined ? missing : [...missing, newest]) await visit(run, version, false);
  // a forum thread that stops carrying its text leaves the version empty: read the wiki page again
  const emptied = pages.map((page) => page.version).filter((version) => !hasText(version, run.db));
  for (const version of [...emptied, ...retryVersions(run.db)]) await visit(run, version, true);
}

/** While the newest version has a successor, store it and look past it. */
async function followChain(run: Run): Promise<void> {
  for (;;) {
    const newest = newestOf(mirrorPages(run.db));
    if (!newest) return;
    let found = false;
    for (const candidate of nextCandidates(newest.version)) {
      if (run.tried.has(candidate)) continue;
      found = await visit(run, candidate, true);
      if (found) break;
    }
    if (!found) return;
  }
}

/**
 * Fetch and store one version page; true when it exists and was stored. A missing candidate is
 * normal; every other failure is collected so the rest of the run still happens.
 */
async function visit(run: Run, version: string, candidate: boolean): Promise<boolean> {
  if (run.tried.has(version) || run.result.requests >= MAX_REQUESTS_PER_RUN) return false;
  run.tried.add(version);
  if (run.result.requests > 0) await run.sleep(REQUEST_GAP_MS);
  run.result.requests += 1;
  const previous = mirrorPages(run.db).find((page) => page.version === version);
  // after a parser change, or when the text is gone, the page must be read again in full
  const reusable = previous?.parserVersion === POE2DB_PARSER_VERSION && hasText(version, run.db);
  try {
    const response = await fetchPoe2dbPage(version, run.contact, {
      etag: reusable ? previous.etag : null,
      lastModified: reusable ? previous.lastModified : null,
    }, run.fetcher);
    if (response.status === 404) {
      if (!candidate) run.result.errors.push(`poe2db ${version}: page not found`);
      setRetry(version, false, run.now().toISOString(), run.db);
      return false;
    }
    if (response.status === 304) {
      if (!previous) throw new Error(`poe2db ${version}: HTTP 304 for a page never fetched`);
      touchMirrorPage(version, run.now().toISOString(), run.db);
      setRetry(version, false, run.now().toISOString(), run.db);
      return true;
    }
    const notes = parsePoe2dbPage(response.html, version);
    const changed = storeMirrorPage(notes, { etag: response.etag, lastModified: response.lastModified }, {
      baselined: run.state.baselinedAt !== null,
      previous,
      now: run.now(),
    }, run.db);
    if (changed) run.result.changed.push(version);
    setRetry(version, false, run.now().toISOString(), run.db);
    return true;
  } catch (error: unknown) {
    if (error instanceof Poe2dbBlockedError) throw error;
    run.result.errors.push(error instanceof Error ? error.message : String(error));
    // without this a later version moves the chain past the page and it is never asked for again
    setRetry(version, true, run.now().toISOString(), run.db);
    return false;
  }
}
