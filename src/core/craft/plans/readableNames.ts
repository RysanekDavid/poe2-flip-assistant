import type { PlanDocument } from "../engine/planDocument";

/** The engine's sentences name some materials by id; a player knows them by their item names. */

/** Ids are lower-case words joined by hyphens; other hyphenated words have no item and stay. */
const ID = /\b[a-z]+(?:-[a-z0-9]+)+\b/g;

export function withNames(doc: PlanDocument, nameOf: (id: string) => string | null): PlanDocument {
  const read = (line: string): string => line.replace(ID, (id) => nameOf(id) ?? id);
  return {
    ...doc,
    verdict: { ...doc.verdict, missing: doc.verdict.missing.map(read), unchecked: doc.verdict.unchecked.map(read) },
    assumptions: doc.assumptions.map(read),
    leftOut: doc.leftOut.map(read),
    notes: doc.notes.map(read),
    ...(doc.remarks ? { remarks: doc.remarks.map((r) => ({ ...r, text: read(r.text) })) } : {}),
    closeCalls: doc.closeCalls?.map((c) => (c.plain ? { ...c, plain: read(c.plain) } : c)) ?? null,
  };
}

/** A tier cut named by its distance from the best tier says nothing to a player: the range does. */
const CUT = /, \d+%\+ below the best tier$/;

function rangeOf(options: ReadonlyArray<{ text: string }>): string | null {
  const firsts = options.map((o) => /^\((\d+)-(\d+)\)%/.exec(o.text));
  if (firsts.length === 0 || firsts.some((m) => m === null)) return null;
  return `${Math.min(...firsts.map((m) => Number(m![1])))}-${Math.max(...firsts.map((m) => Number(m![2])))}%`;
}

type Mods = PlanDocument["starts"][number]["item"]["mods"];

function everyMod(doc: PlanDocument): Mods {
  const steps = doc.plan?.steps ?? [];
  const items = [...doc.starts.map((s) => s.item), ...steps.flatMap((s) => [s.item, ...s.outcomes.map((o) => o.item)]), ...(doc.plan?.ends.map((e) => e.item) ?? [])];
  return items.flatMap((i) => i.mods);
}

/** The document with every such name, wherever it is written, given as the rolls it stands for. */
export function withRanges(doc: PlanDocument): PlanDocument {
  const renames = new Map<string, string>();
  for (const mod of everyMod(doc)) {
    if (mod.kind !== "mod" || !CUT.test(mod.label) || renames.has(mod.label)) continue;
    const range = rangeOf(mod.options);
    if (range) renames.set(mod.label, mod.label.replace(CUT, `, ${range}`));
  }
  if (renames.size === 0) return doc;
  const rename = (text: string): string => [...renames].reduce((t, [from, to]) => t.split(from).join(to), text);
  return JSON.parse(JSON.stringify(doc), (_, value: unknown) => (typeof value === "string" ? rename(value) : value)) as PlanDocument;
}
