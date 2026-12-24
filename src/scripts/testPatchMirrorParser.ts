/* poe2db version pages: strict parsing, the polite client, version order and the note sections.
 * Offline fixtures only. Run: npm run test:patch. */
import assert from "node:assert/strict";
import { groupCards, type CardRow } from "../lib/patchCards";
import { nextCandidates, normalizeVersion, sectionsOf } from "../lib/patchVersions";
import { fetchPoe2dbPage, Poe2dbBlockedError } from "../sources/patchNotes/poe2db/client";
import { poe2dbPageUrl } from "../sources/patchNotes/poe2db/contracts";
import { parsePoe2dbPage } from "../sources/patchNotes/poe2db/parser";
import { readFixture } from "./testPatchHelpers";

const fixture = (version: string): string => readFixture(`poe2db-${version}.html`);
const NONE = { etag: null, lastModified: null };
const CONTACT = "tests@example.invalid";

function testParser(): void {
  const launch = parsePoe2dbPage(fixture("1.0.0"), "1.0.0");
  assert.equal(launch.title, "Content Update 1.0.0");
  assert.deepEqual(launch.headings, ["The Complete Six-Act Campaign", "New Class: The Duelist"]);
  assert.ok(launch.lines.includes("The Duelist learned to wield a blade in the brutal arenas of Oriath."), "paragraphs kept");
  assert.match(launch.bodyText, /^• Rebalanced Unique item: Nightfall\n {2}• The Soaring Midnight skill/m, "nesting kept, nothing repeated");
  assert.deepEqual(launch.hotfixes, []);
  assert.doesNotMatch(launch.bodyText, /<|GGG Tracker|Creative ?Commons|lightbox/, "notes only, as plain text");

  const c = parsePoe2dbPage(fixture("1.0.0c"), "1.0.0c");
  assert.deepEqual(c.hotfixes, ["1.0.0c Hotfix", "1.0.0c Hotfix 5"]);
  assert.match(c.bodyText, /## Conquerors of Wraeclast Changes\n• Halved the Gold cost/);
  assert.deepEqual(parsePoe2dbPage(fixture("1.0.0b"), "1.0.0b").hotfixes, ["1.0.0b Hotfix 2"]);
  const patch = parsePoe2dbPage(fixture("1.0.1"), "1.0.1");
  assert.deepEqual(patch.hotfixes, ["1.0.1 Hotfix", "1.0.1 Hotfix 2"]);
  assert.ok(patch.lines.includes("New Essence: Bloodbound Essence."), "icons dropped, names kept");
  assert.ok(patch.lines.includes("Fixed a client crash."), "a line break stays a space");
  console.log("PASS  the notes block is read as plain text with sections, nesting and hotfixes");
}

function testRejects(): void {
  const page = fixture("1.0.1");
  const reject = (html: string, version: string, reason: RegExp) => assert.throws(() => parsePoe2dbPage(html, version), reason);
  reject(page, "1.0.2", /titled "1\.0\.1 Patch Notes"/);
  reject("<html><head><title>Items - PoE2DB</title></head><body><ul><li>Item</li></ul></body></html>", "1.0.2", /no notes block/);
  reject("<html><head><title>502</title></head><body><h1>Bad gateway</h1></body></html>", "1.0.2", /no notes block/);
  const stub = `<title>1.0.2 Patch Notes - PoE2DB</title><div id="markContent"><h1>1.0.2 Patch Notes</h1><p>Coming soon.</p></div>`;
  reject(stub, "1.0.2", /no change list/);
  reject(page.replace("<title>1.0.1 Patch Notes", "<title>Version 1.0.1"), "1.0.1", /disagree/);
  const german = `<title>1.0.2 Patch Notes - PoE2DB</title><div id="markContent"><h1>1.0.2 Patch Notes</h1><ul><li>Der Schaden ist jetzt nicht mehr für die Spieler und wird mit dem Gegenstand auf den Gegner übertragen.</li></ul></div>`;
  reject(german, "1.0.2", /non-English/);
  console.log("PASS  navigation, stubs, error pages, other versions and other languages are rejected");
}

async function testClient(): Promise<void> {
  assert.equal(poe2dbPageUrl("1.0.0c"), "https://poe2db.tw/us/Version_1.0.0C");
  await assert.rejects(fetchPoe2dbPage("1.0.1", "  ", NONE, async () => { throw new Error("must not be called"); }), /DATA_SOURCE_CONTACT/);
  let seen: { url: string; headers: Headers; redirect: unknown } | null = null;
  const answer = (response: Response) => async (url: string | URL | Request, init?: RequestInit) => {
    seen = { url: String(url), headers: new Headers(init?.headers), redirect: init?.redirect };
    return response;
  };
  const html = new Response("<p>x</p>", { status: 200, headers: { "content-type": "text/html; charset=utf-8", etag: '"a"' } });
  const ok = await fetchPoe2dbPage("1.0.1", CONTACT, { etag: '"old"', lastModified: "Thu" }, answer(html));
  assert.equal(ok.status === 200 && ok.etag, '"a"');
  assert.equal(seen!.url, "https://poe2db.tw/us/Version_1.0.1");
  assert.equal(seen!.headers.get("user-agent"), `POE2TradeChecker/0.1 (+${CONTACT})`);
  assert.equal(seen!.headers.get("if-none-match"), '"old"');
  assert.equal(seen!.headers.get("if-modified-since"), "Thu");
  assert.equal(seen!.redirect, "manual");
  const status = (code: number, headers: Record<string, string> = {}) =>
    fetchPoe2dbPage("1.0.1", CONTACT, NONE, answer(new Response(code === 304 ? null : "", { status: code, headers })));
  assert.equal((await status(304)).status, 304);
  assert.equal((await status(404)).status, 404);
  await assert.rejects(status(403), Poe2dbBlockedError);
  await assert.rejects(status(429, { "retry-after": "120" }), (e: unknown) => e instanceof Poe2dbBlockedError && e.retryAfterMs === 120_000);
  await assert.rejects(status(302, { location: "https://evil.tld/" }), /HTTP 302/);
  await assert.rejects(status(500), /HTTP 500/);
  await assert.rejects(status(200, { "content-type": "application/json" }), /content type/);
  const huge = new Response("x", { status: 200, headers: { "content-type": "text/html" } });
  Object.defineProperty(huge, "body", { value: new Response("x".repeat(3_000_001)).body });
  await assert.rejects(fetchPoe2dbPage("1.0.1", CONTACT, NONE, answer(huge)), /exceeds/);
  console.log("PASS  client: contact required, honest UA, conditional, bounded, 403/429 block");
}

function testVersionsAndSections(): void {
  assert.equal(normalizeVersion("1.0.0C"), "1.0.0c");
  assert.equal(normalizeVersion("thread-12"), null);
  assert.deepEqual(nextCandidates("1.0.1"), ["1.0.1b", "1.0.2", "1.1.0"]);
  assert.deepEqual(nextCandidates("1.0.0c"), ["1.0.0d", "1.0.1", "1.1.0"]);
  assert.deepEqual(sectionsOf("## A\n• one\n  • two\nprose"), [
    { heading: "A", lines: [{ text: "one", depth: 0 }, { text: "two", depth: 1 }, { text: "prose", depth: null }] },
  ]);
  assert.deepEqual(sectionsOf("New Items\n- a\nFixes\n- b").map((s) => s.heading), ["New Items", "Fixes"], "pasted headings");
  assert.equal(sectionsOf("one\ntwo")[0]!.lines.length, 2, "text without bullets stays one block");

  const row = (threadId: number, versionText: string, title: string, publishedText: string, bodyValid = true): CardRow =>
    ({ threadId, sourceOrder: threadId, title, versionText, publishedAt: null, publishedText, bodyValid });
  const groups = groupCards([
    row(4023062, "1.0.0", "1.0.0 Full Release Patch Notes", "Dec 8, 2026", false),
    row(4006000, "0.5.5h", "0.5.5h Patch Notes", "Nov 1, 2026"),
    row(1_000_000_003, "1.0.0b", "1.0.0b Patch Notes", "Dec 14, 2026"),
    row(1_000_000_002, "1.0.1", "1.0.1 Patch Notes", "Dec 23, 2026"),
    row(1_000_000_004, "1.0.0C", "1.0.0c Patch Notes", "Dec 17, 2026"),
    row(4001000, "0.5.5", "0.5.5 Hotfix 10", "Sep 1, 2026"),
    row(4000000, "0.5.5", "0.5.5 Patch Notes", "Aug 1, 2026"),
    row(4023000, "thread-4023000", "Early Access Launch Patch Notes", "Dec 9, 2026"),
  ]);
  assert.deepEqual(groups.map((g) => g.key), ["1.0.1", "1.0.0c", "1.0.0b", "thread-4023000", "1.0.0", "0.5.5h", "0.5.5"]);
  const old = groups.at(-1)!;
  assert.equal(old.main.threadId, 4000000, "the patch notes lead, not a hotfix thread");
  assert.deepEqual(old.related.map((r) => r.threadId), [4001000]);
  console.log("PASS  versions sort by version; note text splits into sections");
}

async function main(): Promise<void> {
  testParser();
  testRejects();
  await testClient();
  testVersionsAndSections();
  console.log("ALL PASS");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
