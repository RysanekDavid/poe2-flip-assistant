import type { DocItem, DocStep, PlanDocument } from "../../../../core/craft/engine/planDocument";
import { shortMod } from "./walkText";

/**
 * A result line can only say that a mod blocks a wanted one. A player checks that against the text on
 * his item, so the mods that do the blocking are named beside the lines.
 */

export interface Blocker {
  /** The short name of the wanted mod that is kept out. */
  blocked: string;
  /** What the mods that keep it out read, each wording once over all its rolls. */
  reads: string[];
}

const NUMBER = /\((\d+)-(\d+)\)|(\d+)/g;

/** Texts that differ only in their numbers are one, from the lowest roll to the highest. */
function readings(texts: ReadonlySet<string>): string[] {
  const shapes = new Map<string, string[]>();
  for (const text of texts) {
    const shape = text.replace(NUMBER, "#");
    shapes.set(shape, [...(shapes.get(shape) ?? []), text]);
  }
  return [...shapes].map(([shape, list]) => {
    const rolls = list.map((text) => [...text.matchAll(NUMBER)].map((m) => [Number(m[1] ?? m[3]), Number(m[2] ?? m[3])] as const));
    let at = 0;
    return shape.replace(/#/g, () => {
      const column = rolls.map((r) => r[at]!);
      at += 1;
      const [low, high] = [Math.min(...column.map(([a]) => a)), Math.max(...column.map(([, b]) => b))];
      return low === high ? `${low}` : `(${low}-${high})`;
    });
  });
}

/** Every mod of the plan that blocks a wanted one, gathered by the one it blocks. */
export function blockersOf(doc: PlanDocument): Blocker[] {
  const found = new Map<string, Set<string>>();
  const items: DocItem[] = (doc.plan?.steps ?? []).flatMap((s: DocStep) => [s.item, ...s.outcomes.map((o) => o.item)]);
  for (const mod of items.flatMap((i) => i.mods)) {
    if (mod.kind !== "mod" || mod.wanted || !mod.blocks) continue;
    const texts = found.get(shortMod(mod.blocks)) ?? new Set<string>();
    for (const option of mod.options) texts.add(option.text.split("\n").join(" / "));
    found.set(shortMod(mod.blocks), texts);
  }
  return [...found].map(([blocked, texts]) => ({ blocked, reads: readings(texts) })).sort((a, b) => a.blocked.localeCompare(b.blocked));
}
