import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import type Database from "better-sqlite3";
import { listPatches, patchBodyTexts, patchDetail, dueSummaryJobs, unannouncedTerminal } from "../db/patchSummaryQueries";
import { officialPatch, reviewOfficialPatch } from "../db/sourceQueries";
import { patchesResponseSchema } from "../lib/patchesContract";
import { toPatchCards, toPatchDetail, toPatchListItem } from "../lib/patchesView";
import { parseMovedPatchUrl, patchSyncProblem } from "../sources/patchNotes/contracts";
import { parsePatchThread, PatchPointerError } from "../sources/patchNotes/parser";
import { syncPatchNotes } from "../sources/patchNotes/store";
import {
  createProjectFixture, notModified, openPatchDb, readFixture, response, syncOptions,
} from "./testPatchHelpers";

const POINTER_URL = "https://pathofexile2.com/community/post/683";
const POINTER_THREAD = 4_006_357;
const BASELINE_THREAD = 4_004_106;
const indexHtml = readFixture("index.html");
const pointerHtml = readFixture("thread-pointer.html");
const newsPostHtml = readFixture("thread-news-post.html");

/** Pointer posts are a known outcome: stored, linked, never fetched, never a failure. */
export async function testPatchPointer(): Promise<void> {
  testPointerParsing();
  testLookAlikeLinksRejected();
  await testPointerSync();
  console.log("patch pointer tests passed");
}

function pointerError(html: string): PatchPointerError {
  try {
    parsePatchThread(html, POINTER_THREAD);
  } catch (error) {
    assert.ok(error instanceof PatchPointerError, `expected a pointer, got: ${String(error)}`);
    return error;
  }
  throw new Error("expected parsePatchThread to throw");
}

function testPointerParsing(): void {
  assert.equal(pointerError(pointerHtml).movedUrl, POINTER_URL);
  const www = pointerHtml.replace("https://pathofexile2.com/", "https://www.pathofexile2.com/");
  assert.equal(pointerError(www).movedUrl, "https://www.pathofexile2.com/community/post/683");
  console.log("PASS  pointer post is detected with its validated link");
}

function testLookAlikeLinksRejected(): void {
  const hostile = [
    "https://pathofexile2.com.evil.tld/community/post/683",
    "https://evil.tld/pathofexile2.com/community/post/683",
    "https://pathofexile2.com@evil.tld/community/post/683",
    "https://pathofexile2.com:8443/community/post/683",
    "https://notpathofexile2.com/community/post/683",
    "https://www.pathofexile.com/community/post/683",
    "http://pathofexile2.com/community/post/683",
    "https://pathofexile2.com/api/community/post/683",
    "https://pathofexile2.com/communityx",
    "/community/post/683",
    "javascript:alert(1)",
  ];
  for (const href of hostile) {
    assert.equal(parseMovedPatchUrl(href), null, href);
    const html = pointerHtml.replace(POINTER_URL, href);
    assert.throws(
      () => parsePatchThread(html, POINTER_THREAD),
      (error: unknown) => error instanceof Error && !(error instanceof PatchPointerError)
        && /no structured patch entries/.test(error.message),
      `a ${href} link is layout drift, not a pointer`,
    );
  }
  // Line-ending agnostic: a Windows checkout may turn the fixture's LF into CRLF.
  const structured = pointerHtml.replace(/<\/div>\s*<\/td> <td/, "<ul><li>Fixed a thing.</li></ul></div></td> <td");
  assert.equal(parsePatchThread(structured, POINTER_THREAD).listItems.length, 1, "real entries win over a link");
  console.log("PASS  look-alike hosts, http, ports, userinfo and other paths are not pointers");
}

async function testPointerSync(): Promise<void> {
  const root = createProjectFixture();
  const db = openPatchDb();
  try {
    const first = await syncPatchNotes(syncOptions(db, root, [
      response(indexHtml, "index-1"), response(pointerHtml, "ptr-1"), response(newsPostHtml, "baseline-1"),
    ]));
    assert.equal(patchSyncProblem(first), null, "a pointer is not a sync problem");
    assert.deepEqual(first.errors, []);
    assert.equal(first.changedThreads, 2);
    assertPointerStored(db);
    assertSourceHealthy(db);
    assertNoSummaryWork(db);
    assertApiExposesMovedUrl(db);
    await assertReviewSurvivesPointerResync(db, root);
    console.log("PASS  sync stores the pointer: no failure, no review reset, no summary, movedUrl in the API");
  } finally {
    db.close();
    rmSync(root, { recursive: true, force: true });
  }
}

function assertPointerStored(db: Database.Database): void {
  const patch = officialPatch(POINTER_THREAD, db);
  assert.equal(patch?.bodyValid, false, "body_valid stays 0: a pointer is not patch text");
  assert.equal(patch?.movedUrl, POINTER_URL);
  assert.equal(patch?.disposition, "pending", "the index's own pending review is untouched");
  const snapshot = db.prepare(`
    SELECT valid, parse_error AS error FROM source_snapshot
    WHERE snapshot_kind = 'thread' AND external_id = ?
  `).get(String(POINTER_THREAD)) as { valid: number; error: string | null } | undefined;
  assert.equal(snapshot?.valid, 0, "an invalid snapshot keeps the unchanged v2 policy identity");
  assert.match(snapshot?.error ?? "", /^pointer to the new Patch Notes site: https:\/\/pathofexile2\.com\//);
}

function assertSourceHealthy(db: Database.Database): void {
  const state = db.prepare(`
    SELECT last_error AS error, consecutive_failures AS failures FROM source_sync_state
    WHERE source_id = 'ggg_poe2_patch_notes'
  `).get() as { error: string | null; failures: number };
  assert.deepEqual(state, { error: null, failures: 0 });
}

function assertNoSummaryWork(db: Database.Database): void {
  assert.deepEqual(dueSummaryJobs(10, new Date().toISOString(), db).map((job) => job.threadId)
    .filter((id) => id === POINTER_THREAD), []);
  assert.deepEqual(unannouncedTerminal(db).filter((row) => row.threadId === POINTER_THREAD), []);
  const job = db.prepare("SELECT status FROM patch_summary WHERE thread_id = ?")
    .get(POINTER_THREAD) as { status: string } | undefined;
  assert.ok(job == null || job.status === "waiting", "no summary job is ever queued for a pointer");
}

function assertApiExposesMovedUrl(db: Database.Database): void {
  const rows = listPatches(db);
  const items = rows.map((row) => toPatchListItem(row, false));
  const page = toPatchCards({ rows, bodyTexts: (ids) => patchBodyTexts(ids, db), mirrors: [] }, { limit: 10, before: null }, false);
  patchesResponseSchema.parse({ ...page, canResummarize: false });
  assert.equal(items.find((item) => item.threadId === POINTER_THREAD)?.movedUrl, POINTER_URL);
  assert.equal(items.find((item) => item.threadId === BASELINE_THREAD)?.movedUrl, null);
  const detailRow = patchDetail(POINTER_THREAD, db);
  assert.ok(detailRow);
  assert.equal(toPatchDetail(detailRow, false).movedUrl, POINTER_URL);
  db.prepare("UPDATE official_patch SET moved_url = ? WHERE thread_id = ?")
    .run("https://evil.tld/community/x", POINTER_THREAD);
  const tampered = listPatches(db).find((row) => row.threadId === POINTER_THREAD);
  assert.ok(tampered);
  assert.throws(() => toPatchListItem(tampered, false), /pathofexile2\.com/, "an untrusted stored link is never served");
  db.prepare("UPDATE official_patch SET moved_url = ? WHERE thread_id = ?").run(POINTER_URL, POINTER_THREAD);
}

async function assertReviewSurvivesPointerResync(db: Database.Database, root: string): Promise<void> {
  // The owner reads the notes on the new site, then records the review by hand.
  reviewOfficialPatch(POINTER_THREAD, "no_gameplay_impact", "owner", "read on pathofexile2.com", null, new Date().toISOString(), db);
  // An invalid snapshot sends no conditional headers, so the thread is fetched again and must stay quiet.
  const unchanged = await syncPatchNotes(syncOptions(db, root, [
    notModified(), response(pointerHtml, "ptr-1"), notModified(),
  ]));
  assert.equal(patchSyncProblem(unchanged), null, "nothing new on the forum is not a failure");
  assertSourceHealthy(db);
  assert.equal(officialPatch(POINTER_THREAD, db)?.disposition, "no_gameplay_impact");
  const edited = pointerHtml.replace("going forward.", "going forward. Thank you!");
  const resync = await syncPatchNotes(syncOptions(db, root, [
    response(indexHtml, "index-2"), response(edited, "ptr-2"), notModified(),
  ]));
  assert.equal(patchSyncProblem(resync), null);
  assert.equal(officialPatch(POINTER_THREAD, db)?.disposition, "no_gameplay_impact", "re-worded text keeps the review");
  const repointed = pointerHtml.replace("/community/post/683", "/community/post/684");
  const moved = await syncPatchNotes(syncOptions(db, root, [
    response(indexHtml, "index-3"), response(repointed, "ptr-3"), notModified(),
  ]));
  assert.equal(patchSyncProblem(moved), null);
  assert.equal(officialPatch(POINTER_THREAD, db)?.movedUrl, "https://pathofexile2.com/community/post/684");
  assert.equal(officialPatch(POINTER_THREAD, db)?.disposition, "pending", "a different link reopens the review");
}
