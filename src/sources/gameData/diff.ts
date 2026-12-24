import type { DataChange, ItemDataDiff } from "../../lib/gameDataContract";
import type { SlimBase, SlimData, SlimMod } from "./slim";

/** Pure "what changed in item data" between two normalised versions, grouped by item class. */

type ModChange = Extract<DataChange, { kind: "mod_changed" | "mod_added" | "mod_removed" }>;

const NUMBER = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)|-?\d+(?:\.\d+)?/g;

const skeletonOf = (text: string): string => text.replace(NUMBER, "#").replace(/\n/g, " ");
const labelOf = (text: string): string => skeletonOf(text).replace(/^\+?#(?=%)/, "");
const valuesOf = (text: string): string =>
  [...text.matchAll(NUMBER)].map((m) => (m[1] === undefined ? m[0] : `${m[1]}-${m[2]}`)).join(", ");

const familyKey = (m: SlimMod): string => `${m.domain}|${m.affix}|${m.family}`;

/** Rank of every mod within its family on one class, lowest modifier level first. */
function tiersOf(data: SlimData, ids: readonly string[]): Map<string, number> {
  const families = new Map<string, Array<[string, number]>>();
  for (const id of ids) {
    const mod = data.mods[id];
    if (!mod) throw new Error(`game data ${data.repoeVersion}: class lists unknown mod ${id}`);
    const key = familyKey(mod);
    families.set(key, [...(families.get(key) ?? []), [id, mod.level]]);
  }
  const tiers = new Map<string, number>();
  for (const members of families.values()) {
    members.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
    members.forEach(([id], index) => tiers.set(id, index + 1));
  }
  return tiers;
}

function modFields(mod: SlimMod, tier: number) {
  return {
    label: labelOf(mod.text),
    text: mod.text,
    affix: mod.affix,
    desecrated: mod.domain === "desecrated",
    tier,
    level: mod.level,
  };
}

/** Null when only letter case moved: the export re-capitalises text without changing the item. */
function changedMod(before: SlimMod, after: SlimMod, tier: number): ModChange | null {
  if (before.text.toLowerCase() === after.text.toLowerCase() && before.level === after.level) return null;
  const sameWording = skeletonOf(before.text).toLowerCase() === skeletonOf(after.text).toLowerCase();
  let from = sameWording ? valuesOf(before.text) : before.text;
  let to = sameWording ? valuesOf(after.text) : after.text;
  if (from === to) {
    from = `modifier level ${before.level}`;
    to = `modifier level ${after.level}`;
  }
  return { kind: "mod_changed", ...modFields(after, tier), from, to };
}

function modChanges(prev: SlimData, next: SlimData, itemClass: string): ModChange[] {
  const before = prev.classes[itemClass] ?? [];
  const after = next.classes[itemClass] ?? [];
  const beforeTiers = tiersOf(prev, before);
  const afterTiers = tiersOf(next, after);
  const changes: ModChange[] = [];
  for (const id of after) {
    const mod = next.mods[id]!;
    const tier = afterTiers.get(id)!;
    const old = beforeTiers.has(id) ? prev.mods[id] : undefined;
    const change = old ? changedMod(old, mod, tier) : { kind: "mod_added" as const, ...modFields(mod, tier), value: valuesOf(mod.text) };
    if (change) changes.push(change);
  }
  for (const id of before) {
    if (afterTiers.has(id)) continue;
    const mod = prev.mods[id]!;
    changes.push({ kind: "mod_removed", ...modFields(mod, beforeTiers.get(id)!), value: valuesOf(mod.text) });
  }
  return changes.sort((a, b) => a.label.localeCompare(b.label) || a.tier - b.tier);
}

function baseLines(before: SlimBase, after: SlimBase) {
  const stats = [...new Set([...Object.keys(before.stats), ...Object.keys(after.stats)])];
  const lines = stats
    .filter((stat) => before.stats[stat]?.toLowerCase() !== after.stats[stat]?.toLowerCase())
    .map((stat) => ({ stat, from: before.stats[stat] ?? null, to: after.stats[stat] ?? null }));
  if (before.name !== after.name) lines.unshift({ stat: "Name", from: before.name, to: after.name });
  return lines;
}

/** Item class → base changes. One display name is listed once even when several ids carry it. */
function baseChanges(prev: SlimData, next: SlimData): Map<string, DataChange[]> {
  const out = new Map<string, Map<string, DataChange>>();
  const put = (itemClass: string, change: DataChange & { name: string }): void => {
    const group = out.get(itemClass) ?? new Map<string, DataChange>();
    group.set(`${change.kind}|${change.name}`, change);
    out.set(itemClass, group);
  };
  for (const [id, base] of Object.entries(next.bases)) {
    const old = prev.bases[id];
    if (!old) {
      put(base.itemClass, { kind: "base_added", name: base.name });
      continue;
    }
    const lines = baseLines(old, base);
    if (lines.length > 0) put(base.itemClass, { kind: "base_changed", name: base.name, lines });
  }
  for (const [id, base] of Object.entries(prev.bases)) {
    if (!next.bases[id]) put(base.itemClass, { kind: "base_removed", name: base.name });
  }
  return new Map([...out].map(([itemClass, group]) => [itemClass, [...group.values()]]));
}

const hasMods = (changes: readonly DataChange[]): boolean => changes.some((c) => c.kind.startsWith("mod_"));

export function diffSlim(prev: SlimData, next: SlimData): ItemDataDiff {
  const bases = baseChanges(prev, next);
  const classes = new Set([...Object.keys(prev.classes), ...Object.keys(next.classes), ...bases.keys()]);
  const groups = [...classes]
    .map((itemClass) => ({ itemClass, changes: [...modChanges(prev, next, itemClass), ...(bases.get(itemClass) ?? [])] }))
    .filter((group) => group.changes.length > 0)
    // modifier changes are what crafting and prices react to, so those classes come first
    .sort((a, b) => Number(hasMods(b.changes)) - Number(hasMods(a.changes)) || a.itemClass.localeCompare(b.itemClass));
  return { schemaVersion: 1, fromVersion: prev.repoeVersion, toVersion: next.repoeVersion, groups };
}
