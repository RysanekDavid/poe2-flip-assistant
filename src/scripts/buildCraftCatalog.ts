/*
 * Derive the slim craft catalog (src/data/poe2/craft/craft-catalog.json.gz) from the committed RePoE
 * snapshot. Run after every `npm run sync:poe2-data`: test:tools:craft-moves fails while the
 * catalog's sourceSha256 differs from repoe/manifest.json. Run: npm run build:craft-catalog
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { gzipSync } from "node:zlib";
import {
  CRAFT_CATALOG_PATH,
  CRAFT_CATALOG_SCHEMA_VERSION,
  CraftCatalogSchema,
} from "../core/tools/craftmoves/catalog";
import { assertBaseCombos, craftParts } from "./repoe/craftCatalog";
import { loadSnapshot } from "./repoe/snapshot";

function sortKeys<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function main(): void {
  const { manifest, repoe, gameDataPatch } = loadSnapshot();
  const { mods, classes, bases, craftedOnly } = craftParts(repoe);
  const catalog = CraftCatalogSchema.parse({
    schemaVersion: CRAFT_CATALOG_SCHEMA_VERSION,
    sourceSha256: manifest.artifact_sha256,
    repoeVersion: manifest.repoe_version,
    gameDataPatch,
    mods: sortKeys(mods),
    classes: sortKeys(classes),
    bases: sortKeys(bases),
  });
  assertBaseCombos(catalog);
  const json = `${JSON.stringify(catalog)}\n`;
  mkdirSync(dirname(CRAFT_CATALOG_PATH), { recursive: true });
  // gzip carries mtime 0 from Node, so an unchanged snapshot rebuilds to identical bytes
  const gz = gzipSync(json, { level: 9 });
  writeFileSync(CRAFT_CATALOG_PATH, gz);
  const ambiguous = Object.values(bases).filter((b) => b.ambiguous).length;
  console.log(
    `[craft-catalog] wrote ${CRAFT_CATALOG_PATH} — ${(gz.length / 1024).toFixed(0)} KB gzip (${(json.length / 1024 / 1024).toFixed(2)} MB raw), ` +
      `${Object.keys(catalog.mods).length} mods (${craftedOnly} crafted-only), ${Object.keys(catalog.classes).length} classes, ` +
      `${Object.keys(bases).length} bases (${ambiguous} ambiguous), data ${gameDataPatch} / RePoE ${manifest.repoe_version}`,
  );
}

main();
