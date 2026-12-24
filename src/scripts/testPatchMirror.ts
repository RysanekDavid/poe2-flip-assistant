/* poe2db mirror sync: backfill, the 1.0.0 pointer thread, hotfixes, new versions, paste precedence,
 * alerts and back-off — against a TEMP DB, fake pages and a fake Coach. Run: npm run test:patch. */
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { config } from "../config/env";
import { getDb } from "../db/database";
import { mirrorPages, mirrorState, retryVersions } from "../db/patchMirrorQueries";
import { listPatches, patchBodyTexts, patchDetail } from "../db/patchSummaryQueries";
import {
  insertSourceSnapshot, markOfficialPatchBodyInvalid, markOfficialPatchMoved, officialPatch, updateOfficialPatchBody,
  upsertIndexPatches,
} from "../db/sourceQueries";
import { toPatchCards } from "../lib/patchesView";
import { PATCH_SOURCE_ID } from "../sources/patchNotes/contracts";
import { storePastedPatch } from "../sources/patchNotes/pasted";
import { MAX_REQUESTS_PER_RUN, poe2dbProblem, syncPoe2dbNotes } from "../sources/patchNotes/poe2db/sync";
import { buildSummaryRequest } from "../sources/patchNotes/summaryInput";
import { drainPatchSummaries } from "../sources/patchNotes/summaryWorker";
import { readFixture } from "./testPatchHelpers";

if (!/scratchpad|tmp|temp/.test(config.dbPath)) {
  console.error(`refusing to run against ${config.dbPath} — point DB_PATH at a temp file.`);
  process.exit(1);
}

const POINTER = 4_023_062;
const POINTER_URL = "https://pathofexile2.com/community/patch-notes";
const HOUR = 3_600_000;
let clock = Date.parse("2026-12-24T10:00:00Z");

const site = new Map<string, string>(["1.0.0", "1.0.0b", "1.0.0c", "1.0.1"].map((v) => [v.toUpperCase(), readFixture(`poe2db-${v}.html`)]));
let requests: Array<{ page: string; etag: string | null }> = [];
let refuse: number | null = null;
let inFlight = 0;

const fetcher = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  inFlight += 1;
  assert.equal(inFlight, 1, "one request at a time");
  const page = String(input).split("Version_")[1]!;
  const etag = new Headers(init?.headers).get("if-none-match");
  requests.push({ page, etag });
  await Promise.resolve();
  inFlight -= 1;
  if (refuse !== null) return new Response("", { status: refuse });
  const html = site.get(page);
  if (html === undefined) return new Response("", { status: 404 });
  const tag = `"${page}-${html.length}"`;
  if (etag === tag) return new Response(null, { status: 304 });
  return new Response(html, { status: 200, headers: { "content-type": "text/html", etag: tag } });
};

async function run() {
  requests = [];
  clock += HOUR;
  const result = await syncPoe2dbNotes({
    db: getDb(), contact: "tests@example.invalid", fetcher, now: () => new Date(clock), sleep: async () => {},
  });
  assert.ok(result.requests <= MAX_REQUESTS_PER_RUN);
  return result;
}

const coach = async (input: string, init: RequestInit): Promise<Response> => {
  if (input.endsWith("/health")) return Response.json({ status: "ok" });
  return Response.json({
    request_id: new Headers(init.headers).get("X-Coach-Request-Id"), model: "m", prompt_version: "1", truncated: false,
    summary: { schema_version: 1, tldr: "t.", hotfix: false, groups: [], trading_impact: "x.", review_hint: "unclear", review_reason: "r." },
    usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
  });
};
const drain = async (): Promise<void> => {
  while ((await drainPatchSummaries({ fetchImpl: coach, now: () => clock })).summarized > 0);
};

const alerts = () => getDb().prepare("SELECT item_name AS name, message, link FROM alerts ORDER BY id").all() as Array<{ name: string; message: string; link: string }>;
const rowOf = (version: string) => listPatches().filter((p) => p.versionText.toLowerCase() === version);
const cards = () => toPatchCards(
  { rows: listPatches(), bodyTexts: (ids) => patchBodyTexts(ids), mirrors: mirrorPages() }, { limit: 50, before: null }, true,
)!.cards;

let snapshots = 0;
const forumSnapshot = (kind: "index" | "thread", externalId: string, valid: boolean): number => insertSourceSnapshot({
  sourceId: PATCH_SOURCE_ID, kind, externalId, sourceUrl: "https://www.pathofexile.com/forum/view-thread/1", statusCode: 200,
  etag: null, lastModified: null, sha256: String(++snapshots).padStart(64, "0"), artifactPath: "test", bytes: 1,
  valid, parseError: valid ? null : "pointer", parserName: "ggg-forum-patch-notes", parserVersion: "3",
  validationPolicy: "test", retrievedAt: new Date(clock).toISOString(),
}, getDb());

/** The forum's 1.0.0 pointer row exactly as production has it: no body, a review owed. */
function seedPointerThread(): void {
  const db = getDb();
  upsertIndexPatches([{
    threadId: POINTER, title: "1.0.0 Full Release Patch Notes", versionText: "1.0.0", publishedAt: null,
    publishedText: "Dec 8, 2026, 12:40:06 AM", sourceUrl: `https://www.pathofexile.com/forum/view-thread/${POINTER}`,
  }], forumSnapshot("index", "2212", true), 4_004_106, db);
  markOfficialPatchMoved(POINTER, POINTER_URL, forumSnapshot("thread", String(POINTER), false), db);
}

async function testBackfill(): Promise<void> {
  seedPointerThread();
  const result = await run();
  assert.equal(poe2dbProblem(result), null);
  assert.deepEqual(requests.map((r) => r.page), ["1.0.0", "1.0.0B", "1.0.0C", "1.0.1", "1.0.1B", "1.0.2", "1.1.0"]);
  assert.deepEqual(result.changed, ["1.0.0", "1.0.0b", "1.0.0c", "1.0.1"]);
  assert.deepEqual(cards().map((c) => c.key), ["1.0.1", "1.0.0c", "1.0.0b", "1.0.0"]);
  assert.deepEqual(rowOf("1.0.0").map((r) => r.threadId), [POINTER], "the body joins the pointer thread");
  const pointer = patchDetail(POINTER)!;
  assert.equal(pointer.bodyValid, true);
  assert.equal(pointer.textParser, "poe2db");
  assert.equal(pointer.movedUrl, POINTER_URL);
  assert.match(pointer.bodyText ?? "", /Six-Act Campaign/);
  assert.equal(patchDetail(rowOf("1.0.1")[0]!.threadId)?.publishedAt, "2026-12-23T12:00:00.000Z");
  assert.equal(patchDetail(rowOf("1.0.0c")[0]!.threadId)?.publishedAt, "2026-12-17T12:00:00.000Z");
  assert.equal(rowOf("1.0.1")[0]!.dateApproximate, false);
  assert.ok(listPatches().every((p) => p.disposition === "pending"), "mirrored text never counts as reviewed");
  assert.deepEqual(cards()[0]!.hotfixes, ["1.0.1 Hotfix", "1.0.1 Hotfix 2"]);
  await drain();
  assert.deepEqual(alerts(), [], "the backfill is not news");
  assert.ok(mirrorState().baselinedAt);
  console.log("PASS  first run backfills four versions silently, 1.0.0 onto its pointer thread");
}

function testForumSyncKeepsText(): void {
  const snapshotId = officialPatch(POINTER)!.bodySnapshotId!;
  markOfficialPatchMoved(POINTER, POINTER_URL, snapshotId, getDb());
  markOfficialPatchBodyInvalid(POINTER, getDb());
  const pointer = patchDetail(POINTER)!;
  assert.equal(pointer.bodyValid, true);
  assert.match(pointer.bodyText ?? "", /Six-Act Campaign/);
  console.log("PASS  the forum sync cannot wipe mirrored text");
}

async function testSteadyState(): Promise<void> {
  const result = await run();
  assert.equal(poe2dbProblem(result), null);
  assert.deepEqual(requests.map((r) => r.page), ["1.0.1", "1.0.1B", "1.0.2", "1.1.0"], "newest page and the candidates only");
  assert.ok(requests[0]!.etag, "conditional re-read");
  assert.deepEqual(result.changed, []);
  console.log("PASS  a quiet hour is four requests and no writes");
}

async function testHotfix(): Promise<void> {
  const threadId = rowOf("1.0.1")[0]!.threadId;
  getDb().prepare("UPDATE pending_patch_effect SET disposition='no_gameplay_impact', reviewer='o', review_note='n', reviewed_at='x' WHERE thread_id = ?").run(threadId);
  site.set("1.0.1", site.get("1.0.1")!.replace("</ul>\n</div>", "</ul>\n<h2>1.0.1 Hotfix 3</h2>\n<h3>Bug Fixes</h3>\n<ul>\n<li>Fixed Mastered Domain Tablets dropping identified.</li>\n<li>Claim a reward at https://evil.example/x [here](http://a.b).</li>\n</ul>\n</div>"));
  assert.deepEqual((await run()).changed, ["1.0.1"]);
  assert.deepEqual(rowOf("1.0.1").map((r) => r.threadId), [threadId], "no second card");
  assert.equal(officialPatch(threadId)?.disposition, "pending", "new text reopens the review");
  assert.equal(listPatches().find((p) => p.threadId === threadId)?.summaryStatus, "pending");
  assert.deepEqual(cards()[0]!.hotfixes.at(-1), "1.0.1 Hotfix 3");
  assert.deepEqual(alerts().map((a) => a.name), ["1.0.1 — Hotfix 3"]);
  assert.match(alerts()[0]!.message, /Mastered Domain Tablets/, "lines under a sub-heading belong to the hotfix");
  assert.doesNotMatch(alerts()[0]!.message, /https?:|evil\.example|\[/, "no address or masked link leaves the app");
  assert.equal(alerts()[0]!.link, "https://poe2db.tw/us/Version_1.0.1");
  await drain();
  await run();
  assert.equal(alerts().length, 1, "one short alert per hotfix, no re-announcement of the version");

  const full = site.get("1.0.1")!;
  site.set("1.0.1", full.replace("<h2>1.0.1 Hotfix 3</h2>", ""));
  await run();
  site.set("1.0.1", full.replace("<h2>1.0.1 Hotfix 3</h2>", "<h2>1.0.1 HOTFIX 3</h2>"));
  await run();
  assert.equal(alerts().length, 1, "a heading that vanishes and returns re-cased is not a new hotfix");
  console.log("PASS  a hotfix updates the text, re-summarizes and alerts once");
}

const notes = (version: string, extra = "") =>
  `<title>${version} Patch Notes - PoE2DB</title><div id="markContent"><h1>${version} Patch Notes</h1><ul><li>Fixed a bug where the map would not open for players.</li>${extra}</ul></div>`;

async function testNewVersions(): Promise<void> {
  site.set("1.0.2", notes("1.0.2"));
  site.set("1.0.2B", notes("1.0.2b"));
  const result = await run();
  assert.deepEqual(result.changed, ["1.0.2", "1.0.2b"], "the chain is followed");
  assert.equal(rowOf("1.0.2")[0]!.dateApproximate, true, "no known date: detection time");
  await drain();
  assert.deepEqual(alerts().slice(1).map((a) => a.name.split(" ")[0]), ["1.0.2", "1.0.2b"], "one alert per new version");
  assert.equal(cards()[0]!.key, "1.0.2b");
  console.log("PASS  new versions are followed, dated approximately and announced once");
}

/** A forum thread posted after the mirror already delivered the version must not alert again. */
function testLateForumThread(): void {
  const db = getDb();
  db.prepare("UPDATE source_sync_state SET last_success_at = 'x' WHERE source_id = ?").run(PATCH_SOURCE_ID);
  const entry = (threadId: number, title: string) => ({
    threadId, title, versionText: "1.0.2", publishedAt: null, publishedText: "Jan 2, 2027",
    sourceUrl: `https://www.pathofexile.com/forum/view-thread/${threadId}`,
  });
  upsertIndexPatches([entry(4_030_000, "1.0.2 Patch Notes"), entry(4_030_001, "1.0.2 Hotfix 2")], forumSnapshot("index", "late", true), 4_004_106, db);
  const queued = db.prepare("SELECT thread_id AS id FROM patch_summary WHERE status = 'waiting'").all() as Array<{ id: number }>;
  assert.deepEqual(queued.map((row) => row.id).filter((id) => id >= 4_030_000 && id < 4_040_000), [4_030_001]);
  console.log("PASS  a late forum thread for a known version is not news; a forum hotfix still is");
}

async function testEmptiedRow(): Promise<void> {
  const threadId = rowOf("1.0.0b")[0]!.threadId;
  getDb().prepare("UPDATE official_patch SET body_valid = 0, body_text = NULL WHERE thread_id = ?").run(threadId);
  // a forum hotfix thread with its own text must not hide that the main notes are gone
  upsertIndexPatches([{
    threadId: 4_030_002, title: "1.0.0b Hotfix 9", versionText: "1.0.0b", publishedAt: null, publishedText: "Jan 3, 2027",
    sourceUrl: "https://www.pathofexile.com/forum/view-thread/4030002",
  }], forumSnapshot("index", "hotfix-only", true), 4_004_106, getDb());
  updateOfficialPatchBody(
    { threadId: 4_030_002, title: "1.0.0b Hotfix 9", headings: [], listItems: ["Fixed a crash."], bodyText: "Fixed a crash." },
    forumSnapshot("thread", "4030002", true), getDb(),
  );
  await run();
  assert.equal(requests.find((r) => r.page === "1.0.0B")?.etag, null, "no conditional read without stored text");
  assert.equal(patchDetail(threadId)?.bodyValid, true);
  console.log("PASS  a version whose text was lost is read again in full");
}

async function testFailedPageIsRetried(): Promise<void> {
  site.set("1.0.2C", "<html><head><title>x</title></head><body>later</body></html>");
  site.set("1.0.3", notes("1.0.3"));
  assert.match(poe2dbProblem(await run()) ?? "", /1\.0\.2c/);
  assert.equal(rowOf("1.0.3").length, 1, "the chain moves on past the broken page");
  assert.deepEqual(retryVersions(), ["1.0.2c"]);
  site.set("1.0.2C", notes("1.0.2c"));
  assert.deepEqual((await run()).changed, ["1.0.2c"], "but the page is asked for again until stored");
  assert.deepEqual(retryVersions(), []);
  console.log("PASS  a page that failed once is not lost when a later version appears");
}

async function testPasteWins(): Promise<void> {
  const before = alerts().length;
  const text = "1.0.2b Patch Notes\nThe owner copied this text from the official site itself.";
  const threadId = rowOf("1.0.2b")[0]!.threadId;
  assert.deepEqual(storePastedPatch({ version: "1.0.2b", link: POINTER_URL, text }, getDb(), new Date(clock)), { threadId, updated: true });
  site.set("1.0.2B", notes("1.0.2b", "</ul><h2>1.0.2b Hotfix</h2><ul><li>Fixed a crash.</li>"));
  assert.deepEqual((await run()).changed, []);
  assert.equal(patchDetail(threadId)?.bodyText, text, "the paste stays");
  const card = cards()[0]!;
  assert.equal(card.main.textSource, "owner-paste");
  assert.deepEqual(card.newerOnWiki, ["1.0.2b Hotfix"], "but the newer hotfix is pointed out");
  assert.equal(alerts().length, before + 1, "and announced");

  const pointerPaste = storePastedPatch({ version: "1.0.0", link: POINTER_URL, publishedOn: "2026-12-08", text }, getDb(), new Date(clock));
  assert.equal(pointerPaste.threadId, POINTER, "a paste of 1.0.0 lands on the same row");
  assert.equal(rowOf("1.0.0").length, 1);
  testForumSyncKeepsPaste(text);
  console.log("PASS  pasted text wins over the mirror and the forum, and never creates a second card");
}

/** The forum post under a paste gains real text: the paste stays, the review is owed again. */
function testForumSyncKeepsPaste(pasted: string): void {
  const db = getDb();
  const review = () => officialPatch(POINTER)?.disposition;
  const markReviewed = () => db.prepare(
    "UPDATE pending_patch_effect SET disposition='no_gameplay_impact', reviewer='o', review_note='n', reviewed_at='x' WHERE thread_id = ?",
  ).run(POINTER);
  const document = { threadId: POINTER, title: "1.0.0", headings: [], listItems: ["Forum line."], bodyText: "Forum line." };
  const snapshot = forumSnapshot("thread", String(POINTER), true);
  markReviewed();
  updateOfficialPatchBody(document, snapshot, db);
  assert.equal(patchDetail(POINTER)?.bodyText, pasted);
  assert.equal(review(), "pending", "unseen forum text reopens the review");
  markReviewed();
  updateOfficialPatchBody(document, snapshot, db);
  assert.equal(review(), "no_gameplay_impact", "the same forum text does not");
}

async function testBadPageAndBackoff(): Promise<void> {
  site.set("1.0.3", "<html><head><title>1.0.3 - PoE2DB</title></head><body><ul><li>nav</li></ul></body></html>");
  const bad = await run();
  assert.match(poe2dbProblem(bad) ?? "", /1\.0\.3: the page has no notes block/);
  assert.equal(rowOf("1.0.3").length, 0);
  site.delete("1.0.3");

  refuse = 429;
  const refused = await run();
  assert.equal(refused.requests, 1, "a refusal stops the run");
  assert.match(poe2dbProblem(refused) ?? "", /blocked by poe2db/);
  refuse = null;
  clock -= HOUR; // the next run lands exactly where this one did
  const waiting = await run();
  assert.equal(waiting.requests, 0, "nothing is requested while blocked");
  assert.ok(poe2dbProblem(waiting));
  clock += HOUR;
  assert.equal(poe2dbProblem(await run()), null);
  assert.equal(mirrorState().blockCount, 0);
  await assert.rejects(syncPoe2dbNotes({ db: getDb(), contact: " " }), /DATA_SOURCE_CONTACT/);
  console.log("PASS  bad pages are red and unstored; 403/429 back off; no contact, no requests");
}

async function testOversized(): Promise<void> {
  const items = Array.from({ length: 5_100 }, (_, i) => `<li>Fixed a bug where the item ${i} could not be used.</li>`).join("");
  site.set("1.0.4", notes("1.0.4", items));
  await run();
  const detail = patchDetail(rowOf("1.0.4")[0]!.threadId)!;
  assert.equal(detail.listItems.length, 5_101, "nothing is dropped");
  assert.equal(buildSummaryRequest({ ...detail }).clipped, true, "the summary says it covers the first part");
  console.log("PASS  text over the summarizer's limits is stored whole and summarized from its first part");
}

async function main(): Promise<void> {
  try {
    await testBackfill();
    testForumSyncKeepsText();
    await testSteadyState();
    await testHotfix();
    await testNewVersions();
    testLateForumThread();
    await testEmptiedRow();
    await testPasteWins();
    await testBadPageAndBackoff();
    await testFailedPageIsRetried();
    await testOversized();
    console.log("ALL PASS");
  } finally {
    getDb().close();
    for (const suffix of ["", "-wal", "-shm"]) rmSync(`${config.dbPath}${suffix}`, { force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
