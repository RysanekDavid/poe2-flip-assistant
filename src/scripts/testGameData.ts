/* Game data updates: version compare, diff, committed seed, the watcher job and its single alert,
 * recipe matching, the timeline merge and the child-process extractor — against a TEMP DB with no
 * network. Run: npm run test:patch (runWithTestEnv.ts sets DB_PATH + AUTH_SECRET). */
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { config } from "../config/env";
import { RECIPES } from "../core/craftRecipes";
import { loadCraftCatalog } from "../core/tools/craftmoves/catalog";
import { getDb } from "../db/database";
import { migrateGameData } from "../db/gameDataMigrations";
import { listGameDataUpdates, readGameDataBaseline, writeGameDataBaseline } from "../db/gameDataQueries";
import { mergeTimeline } from "../lib/patchesTimeline";
import type { DataUpdate } from "../lib/gameDataContract";
import type { PatchCardData } from "../lib/patchesContract";
import { checkGameData, type GameDataDeps } from "../sources/gameData/check";
import { diffSlim } from "../sources/gameData/diff";
import { extractSlim } from "../sources/gameData/extract";
import { RECIPE_CATEGORY_CLASSES, statKey, withRecipes } from "../sources/gameData/recipeTouch";
import { fetchRepoeVersion } from "../sources/gameData/repoeClient";
import { CRAFTED_GROUP, type SlimData, type SlimMod } from "../sources/gameData/slim";
import { compareDataVersions, gamePatchOf } from "../sources/gameData/version";

if (!/scratchpad|tmp|temp/.test(config.dbPath)) {
  console.error(`refusing to run against ${config.dbPath} — point DB_PATH at a temp file.`);
  process.exit(1);
}

const mod = (text: string, level: number, family = "fire"): SlimMod => ({ text, affix: "suffix", domain: "item", family, level });

function slim(version: string, over: Partial<SlimData> = {}): SlimData {
  return {
    schemaVersion: 1,
    repoeVersion: version,
    mods: { low: mod("(8-12)% increased Fire Damage", 8), high: mod("(23-28)% increased Fire Damage", 60) },
    classes: { Rings: ["high", "low"] },
    bases: { "Metadata/A": { name: "Old Name", itemClass: "Rings", stats: { Ward: "49" } } },
    ...over,
  };
}

const NEXT = slim("1.0.1.2.2", {
  mods: {
    low: mod("(8-12)% Increased Fire Damage", 8),
    high: mod("(24-28)% increased Fire Damage", 60),
    cold: mod("Adds (1-2) to (3-4) Cold damage to Attacks", 1, "cold"),
  },
  classes: { Rings: ["cold", "high", "low"] },
  bases: {
    "Metadata/A": { name: "New Name", itemClass: "Rings", stats: { Ward: "59" } },
    "Metadata/B": { name: "Bat Idol", itemClass: "Runes, soul cores & idols", stats: {} },
  },
});

function testVersions(): void {
  assert.equal(compareDataVersions("1.0.10", "1.0.9"), 1, "numeric, not text order");
  assert.equal(compareDataVersions("1.0.1", "1.0.1.0"), 0);
  assert.equal(compareDataVersions("1.0.0.5.3", "1.0.1.2.2"), -1);
  assert.throws(() => compareDataVersions("1.0", "1.0.1"), /not a game data version/);
  assert.equal(gamePatchOf("1.0.1.2.2"), "1.0.1");
  console.log("PASS  version compare is numeric; patch label is the first three parts");
}

function testDiff(): void {
  const diff = diffSlim(slim("1.0.0.1"), NEXT);
  const rings = diff.groups.find((g) => g.itemClass === "Rings")!.changes;
  const changed = rings.filter((c) => c.kind === "mod_changed");
  assert.equal(changed.length, 1, "a case-only text change is not a change");
  assert.deepEqual(
    changed.map((c) => c.kind === "mod_changed" && [c.label, c.tier, c.from, c.to]),
    [["% increased Fire Damage", 2, "23-28", "24-28"]],
  );
  assert.ok(rings.some((c) => c.kind === "mod_added" && c.value === "1-2, 3-4"));
  const renamed = rings.find((c) => c.kind === "base_changed");
  assert.deepEqual(renamed?.kind === "base_changed" && renamed.lines, [
    { stat: "Name", from: "Old Name", to: "New Name" },
    { stat: "Ward", from: "49", to: "59" },
  ]);
  assert.deepEqual(diff.groups.at(-1)?.changes, [{ kind: "base_added", name: "Bat Idol" }]);
  assert.deepEqual(diffSlim(NEXT, NEXT).groups, []);
  console.log("PASS  diff: tier ranges, added mods, renamed/changed/new bases, no noise");
}

function testSeed(): void {
  const db = getDb();
  migrateGameData(db);
  const updates = listGameDataUpdates(10, db);
  assert.equal(updates.length, 1, "the seed is stored exactly once");
  const [seed] = updates;
  assert.equal(seed!.patch, "1.0.1");
  assert.equal(seed!.publishedOn, "2026-12-23");
  const rings = seed!.diff.groups.find((g) => g.itemClass === "Rings")!.changes;
  assert.ok(rings.some((c) => c.kind === "mod_changed" && c.label === "% increased Fire Damage" && c.tier === 4
    && c.from === "23-28" && c.to === "24-28"), "1.0.1 ring fire damage tier 4");
  const alerts = db.prepare("SELECT COUNT(*) AS n FROM alerts").get() as { n: number };
  assert.equal(alerts.n, 0, "the seed never alerts");
  console.log("PASS  the committed 1.0.0 -> 1.0.1 seed is stored once and silently");
}

function deps(version: string, remote: SlimData, calls: string[]): GameDataDeps {
  return {
    fetchVersion: async () => version,
    extractRemote: async (v) => {
      calls.push(v);
      return remote;
    },
    now: () => new Date("2027-01-05T10:00:00.000Z"),
  };
}

const alertRows = (): Array<{ itemId: string; type: string }> =>
  getDb().prepare("SELECT item_id AS itemId, type FROM alerts ORDER BY id").all() as Array<{ itemId: string; type: string }>;

async function testWatcherJob(): Promise<void> {
  const calls: string[] = [];
  assert.equal(readGameDataBaseline()?.repoeVersion, "1.0.1.2.2", "a fresh database starts from the committed baseline");
  writeGameDataBaseline(slim("1.0.1.2.2"));
  const idle = await checkGameData(deps("1.0.1.2.2", NEXT, calls));
  assert.equal(idle.recorded, null);
  assert.deepEqual(calls, [], "no large download without a newer version");

  const newer = { ...NEXT, repoeVersion: "1.0.2.1" };
  const first = await checkGameData(deps("1.0.2.1", newer, calls));
  assert.equal(first.recorded?.alerted, true);
  assert.deepEqual(alertRows(), [{ itemId: "gamedata:1.0.2.1", type: "PATCH" }]);
  assert.equal(listGameDataUpdates(1)[0]?.publishedOn, "2027-01-05");

  const again = await checkGameData(deps("1.0.2.1", newer, calls));
  assert.equal(again.recorded, null, "a restart sees the recorded version");
  assert.equal(alertRows().length, 1);

  const same = { ...newer, repoeVersion: "1.0.2.2" };
  const seen = await checkGameData(deps("1.0.2.2", same, calls));
  assert.equal(seen.deferred, true, "no changes is believed only on the second sighting");
  assert.equal(readGameDataBaseline()?.repoeVersion, "1.0.2.1", "a possibly stale export never becomes the baseline");
  const reExport = await checkGameData(deps("1.0.2.2", same, calls));
  assert.equal(reExport.recorded?.alerted, false, "a re-export with no item changes is silent");
  assert.equal(readGameDataBaseline()?.repoeVersion, "1.0.2.2");
  assert.equal(listGameDataUpdates(10).length, 2);
  assert.equal(alertRows().length, 1);

  await assert.rejects(checkGameData(deps("1.0.3.1", newer, calls)), /expected 1.0.3.1/);
  const truncated = slim("1.0.3.1", { mods: {}, classes: {} });
  await assert.rejects(checkGameData(deps("1.0.3.1", truncated, calls)), /refusing the export/);
  assert.equal(readGameDataBaseline()?.repoeVersion, "1.0.2.2");
  assert.equal(alertRows().length, 1);
  console.log("PASS  watcher records a newer version once, alerts once, stays quiet on re-exports");
}

async function testIndexRequest(): Promise<void> {
  const seen: Array<{ url: string; agent: string }> = [];
  const version = await fetchRepoeVersion("ops@example.invalid", async (url, init) => {
    seen.push({ url, agent: new Headers(init.headers).get("User-Agent") ?? "" });
    return new Response("<p>PoE2 version 1.0.1.2.2</p>");
  });
  assert.equal(version, "1.0.1.2.2");
  assert.deepEqual(seen, [{ url: "https://repoe-fork.github.io/poe2/", agent: "poe2-coach/1.0 (contact: ops@example.invalid)" }]);
  await assert.rejects(fetchRepoeVersion(""), /DATA_SOURCE_CONTACT/);
  await assert.rejects(fetchRepoeVersion("a@b.invalid", async () => new Response("", { status: 503 })), /HTTP 503/);
  console.log("PASS  one honest index request, loud without a contact or on an HTTP error");
}

/**
 * A searched stat that no modifier of the leg's own item class reduces to never produces "Used by".
 * Counters and the resistance total are trade2 constructs; the gloves skill level spawns only on a
 * base-specific tag the slim data does not carry.
 */
function testEveryRecipeStatResolves(): void {
  const counters = new Set(["# Prefix Modifiers", "# Suffix Modifiers", "+#% total Elemental Resistance"]);
  const data = readGameDataBaseline()!;
  const bases = loadCraftCatalog().bases;
  const keysOf = (itemClass: string): string[] =>
    (data.classes[itemClass] ?? []).flatMap((id) => data.mods[id]!.text.split("\n").map(statKey));
  const unmatched = new Set<string>();
  for (const recipe of RECIPES) {
    for (const leg of [recipe.base, recipe.result]) {
      const itemClass = (leg.category && RECIPE_CATEGORY_CLASSES[leg.category]) || bases[leg.type ?? ""]?.itemClass;
      if (!itemClass) continue;
      const known = new Set([...keysOf(itemClass), ...keysOf(CRAFTED_GROUP)]);
      for (const { text } of leg.stats) {
        if (!counters.has(text) && !known.has(statKey(text))) unmatched.add(`${itemClass}: ${text}`);
      }
    }
  }
  assert.deepEqual([...unmatched], ["Gloves: # to Level of all Projectile Skills"]);
}

function testRecipes(): void {
  for (const recipe of RECIPES) {
    for (const leg of [recipe.base, recipe.result]) {
      if (leg.category && leg.stats.length > 0) assert.ok(RECIPE_CATEGORY_CLASSES[leg.category], `unmapped category ${leg.category}`);
    }
  }
  assert.equal(statKey("Adds (1-2) to (3-4) Cold damage to Attacks"), statKey("Adds # to # Cold Damage to Attacks"));
  const bases = loadCraftCatalog().bases;
  const update = withRecipes(
    { version: "2.0.0", previousVersion: "1.0.1", patch: "2.0.0", publishedOn: "2027-01-01", diff: diffSlim(slim("1.0.1.0"), { ...NEXT, repoeVersion: "2.0.0" }) },
    RECIPES,
    (name) => bases[name]?.itemClass ?? null,
  );
  const added = update.groups[0]!.changes.find((c) => c.change.kind === "mod_added")!;
  const label = RECIPES.find((r) => r.key === "ring_catalysing_exalt")!.label;
  assert.ok(added.recipes.includes(label), "a flat cold ring change names the ring recipe that slams it");
  console.log("PASS  changed modifiers name the recipes that use them");
}

/** Indirect dependencies: resistance totals, essence modifiers (no item class) and renamed bases. */
function testIndirectRecipeUse(): void {
  const diff = {
    schemaVersion: 1 as const,
    fromVersion: "1.0.1",
    toVersion: "2.0.0",
    groups: [
      { itemClass: "Boots", changes: [{ kind: "mod_changed" as const, label: "l", text: "+(20-25)% to Fire Resistance", affix: "suffix" as const, desecrated: false, tier: 1, level: 1, from: "a", to: "b" }] },
      { itemClass: CRAFTED_GROUP, changes: [{ kind: "mod_added" as const, label: "l", text: "Adds # to # Cold Damage to Attacks", affix: "prefix" as const, desecrated: false, tier: 1, level: 1, value: "v" }] },
      { itemClass: "Amulets", changes: [{ kind: "base_changed" as const, name: "Renamed", lines: [{ stat: "Name", from: "Stellar Amulet", to: "Renamed" }] }] },
    ],
  };
  const update = withRecipes({ version: "2.0.0", previousVersion: "1.0.1", patch: "2.0.0", publishedOn: "2027-01-01", diff }, RECIPES, () => null);
  const [resistance, essence, renamed] = update.groups.map((g) => g.changes[0]!.recipes);
  assert.ok(resistance!.length > 0, "a fire resistance tier moves the total-resistance recipes");
  assert.ok(essence!.includes(RECIPES.find((r) => r.key === "ring_catalysing_exalt")!.label));
  assert.ok(renamed!.length > 0, "the old base name still finds its recipes");
}

function testTimeline(): void {
  const card = (version: string): PatchCardData => ({
    key: version, version, related: [], hotfixes: [], newerOnWiki: [], wikiUrl: null,
    main: {
      threadId: 1, title: "t", versionText: version, publishedAt: null, publishedText: "Dec 8, 2026, 12:40:06 AM",
      sourceUrl: "https://x.invalid", bodyValid: true, movedUrl: null, textSource: "forum", textUrl: null,
      publishedApproximate: false, review: null, summary: null,
    },
  });
  const update: DataUpdate = { version: "1.0.1.2.2", previousVersion: "1.0.0", patch: "1.0.1", publishedOn: "2026-12-23", groups: [] };
  const shape = (hasOlder: boolean, versions: string[]) => mergeTimeline(versions.map(card), [update], hasOlder)
    .map((e) => (e.kind === "data" ? "data" : `${e.card.version}${e.updates.length > 0 ? "+data" : ""}`));
  assert.deepEqual(shape(false, ["1.0.1", "1.0.0"]), ["1.0.1+data", "1.0.0"], "inside the version's card");
  assert.deepEqual(shape(true, ["1.0.1"]), ["1.0.1+data"]);
  // no notes for 1.0.1 yet: listed by version, whatever dates the forum rows carry
  assert.deepEqual(shape(false, ["1.0.0c", "1.0.0"]), ["data", "1.0.0c", "1.0.0"]);
  assert.deepEqual(shape(true, ["1.0.0"]), ["data", "1.0.0"], "never withheld while a card is older");
  assert.deepEqual(shape(true, ["1.0.2"]), ["1.0.2"], "waits for the older page");
  assert.deepEqual(shape(false, ["1.0.2"]), ["1.0.2", "data"]);
  assert.deepEqual(shape(false, []), ["data"]);
  console.log("PASS  an item data update sits inside its version's card, never hidden by dates");
}

async function testExtractor(): Promise<void> {
  const manifest = JSON.parse(readFileSync("src/data/poe2/repoe/manifest.json", "utf8")) as { repoe_version: string };
  const data = await extractSlim(["--committed"]);
  assert.equal(data.repoeVersion, manifest.repoe_version);
  assert.ok((data.classes.Rings?.length ?? 0) > 50);
  assert.ok(Object.values(data.bases).some((b) => b.name === "Bat Idol"));
  console.log("PASS  the child process extracts the committed snapshot");
}

async function main(): Promise<void> {
  getDb();
  try {
    testVersions();
    testDiff();
    testSeed();
    testEveryRecipeStatResolves(); // reads the committed baseline, before the watcher test replaces it
    await testWatcherJob();
    await testIndexRequest();
    testRecipes();
    testIndirectRecipeUse();
    testTimeline();
    await testExtractor();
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
