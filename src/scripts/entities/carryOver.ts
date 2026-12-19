/*
 * Guard against a whole entity kind vanishing from a rebuild. trade2 `data/static` listed no lineage
 * gems on 2026-12-19 although RePoE 1.0.0 still releases them; dropping them would silently unprice
 * them and break every reference, so a vanished kind fails the build unless `--carry` keeps it.
 */
import type { EntityKind, EntityRow } from "../../core/entities/schema";
import { itemText, type EntityRepoe } from "./repoeText";

/** Kinds the previous catalog had and the fresh rows have none of. */
export function vanishedKinds(previous: readonly EntityRow[], next: readonly EntityRow[]): EntityKind[] {
  const present = new Set(next.map((r) => r.kind));
  return [...new Set(previous.map((r) => r.kind))].filter((kind) => !present.has(kind));
}

/** Previous rows of `kind` whose item RePoE still releases, with their game text re-read. */
export function carryOverRows(previous: readonly EntityRow[], kind: EntityKind, repoe: EntityRepoe): EntityRow[] {
  return previous.flatMap((row) => {
    if (row.kind !== kind || row.repoe_id === null) return [];
    const base = repoe.base_items[row.repoe_id];
    if (!base || base.name !== row.name || base.release_state !== "released") return [];
    const text = itemText(row.repoe_id, base, repoe);
    return [{ ...row, summary: text.summary, directions: text.directions }];
  });
}

/** `next` plus the carried kinds. Throws on an unflagged vanished kind and on a flag nothing needs. */
export function withCarriedKinds(
  previous: readonly EntityRow[],
  next: readonly EntityRow[],
  carry: readonly string[],
  repoe: EntityRepoe,
): EntityRow[] {
  const vanished = vanishedKinds(previous, next);
  const unflagged = vanished.filter((kind) => !carry.includes(kind));
  if (unflagged.length > 0) {
    throw new Error(`no ${unflagged.join(", ")} rows left — confirm the removal by hand, or rebuild with --carry ${unflagged.join(",")}`);
  }
  const unused = carry.filter((kind) => !vanished.some((v) => v === kind));
  if (unused.length > 0) throw new Error(`--carry ${unused.join(",")}: nothing vanished for it — drop the flag`);
  const carried = vanished.flatMap((kind) => {
    const rows = carryOverRows(previous, kind, repoe);
    console.warn(`[entities] WARN carried ${rows.length} ${kind} rows from the previous catalog`);
    return rows;
  });
  return [...next, ...carried];
}
