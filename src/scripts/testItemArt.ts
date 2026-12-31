/*
 * Item art lookup: which file answers a poecdn URL or a base name, and in what order sources are
 * tried. Run: tsx src/scripts/testItemArt.ts
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { loadEntityCatalog } from "../core/entities/load";
import { marketIconUrl } from "../core/entities/iconUrl";
import { ALL_PREVIEWS } from "../core/craftPreview/allPreviews";
import { artFile, artPathOf, artSources, basePathOf, ITEM_ART_ROUTE } from "../lib/gameArt";
import { CURRENCY_ART } from "../lib/currencyArt";
import { BASE_ART_FILE, buildBaseArt } from "./baseArt";

const committed = readFileSync(BASE_ART_FILE, "utf8").replace(/\r\n/g, "\n");
assert.equal(committed, `${JSON.stringify(buildBaseArt())}\n`, "base-art.json matches the snapshot (npm run build:base-art)");

assert.equal(artPathOf(CURRENCY_ART.div), "2DItems/Currency/CurrencyModValues");
const divFile = `${ITEM_ART_ROUTE}/2ditems/currency/currencymodvalues.webp`;
assert.deepEqual(artSources(CURRENCY_ART.div), [divFile, CURRENCY_ART.div], "our copy first, then the original");
for (const url of ["/_next/static/media/waystone.png", "https://web.poecdn.com/gen/image/bm90LWpzb24/0123456789/x.png", "https://example.com/a.png"]) {
  assert.deepEqual(artSources(url), [url], `${url} is used as it is`);
}
assert.deepEqual(artSources(null), []);
assert.deepEqual(artSources("", "Not A Base"), []);
assert.equal(basePathOf("constructor"), null, "only real base names");
assert.throws(() => artFile("../../etc/passwd"), /unexpected art path/);

for (const { base } of Object.values(ALL_PREVIEWS)) assert.ok(basePathOf(base), `${base}: recipe base has an art path`);
const bow = artSources(null, "Warmonger Bow");
assert.equal(bow.length, 1, "a base finds its art without any URL");

// poe.ninja's own asset host (current league) must end at our file, by exchange id or by file name
const AUG = "https://web.poecdn.com/gen/image/WzI1LDE0LHsiZiI6IjJESXRlbXMvQ3VycmVuY3kvQ3VycmVuY3lBZGRNb2RUb01hZ2ljIiwic2NhbGUiOjEsInJlYWxtIjoicG9lMiJ9XQ/c8ad0ddc84/CurrencyAddModToMagic.png";
const NINJA_AUG = "https://assets.poe.ninja/poe2/items/stackablecurrency/currencyaddmodtomagic.webp";
const augFile = `${ITEM_ART_ROUTE}/2ditems/currency/currencyaddmodtomagic.webp`;
for (const id of ["perfect-orb-of-augmentation", "an-id-the-catalog-lacks"]) assert.equal(artSources(marketIconUrl(id, NINJA_AUG))[0], augFile, id);
assert.equal(marketIconUrl("aug", AUG), AUG, "a poecdn URL stays");
assert.equal(marketIconUrl("aug", AUG.replace("https://web.poecdn.com", "")), AUG, "a root-relative poecdn path gets its host");
assert.equal(artSources(marketIconUrl("aug", null))[0], augFile, "no icon from the market: the catalog's");
assert.equal(marketIconUrl("an-id-the-catalog-lacks", "https://assets.poe.ninja/poe2/items/x/unknown.webp"), null, "never a host the CSP blocks");

const catalogArt = loadEntityCatalog().entities.flatMap((e) => (e.icon_url === null ? [] : [{ id: e.id, path: artPathOf(e.icon_url) }]));
for (const { id, path } of catalogArt) assert.ok(path, `${id}: icon URL carries an art path`);

// every file must be reachable under a name the app asks for, and names must not collide on Windows
const paths = [...new Set([...buildBaseArt().paths, ...catalogArt.map((a) => a.path ?? "")])];
const files = new Set(paths.map(artFile));
assert.equal(files.size, new Set(paths.map((p) => p.toLowerCase())).size, "two art paths share one file name");
const root = join(process.cwd(), "public", "item-art");
const onDisk = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => relative(root, join(f.parentPath, f.name)).replace(/\\/g, "/"));
for (const f of onDisk) assert.ok(files.has(f), `${f}: no item uses this file`);

console.log(`item art: ${onDisk.length} of ${files.size} pictures on disk, all checks passed`);
