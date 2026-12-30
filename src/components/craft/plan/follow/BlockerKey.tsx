import type { DocItem, PlanDocument } from "../../../../core/craft/engine/planDocument";
import { blockedName } from "../blockedNames";
import { blockersOf, type Blocker } from "./blockers";
import { blockingSides } from "./blockingText";
import { shortMod } from "./walkText";

/** What to look for on the item where a line says that a mod blocks a wanted one. */

/** The blocked mods the texts name; a sentence that names none can mean any the item still lacks. */
export function blockersShown(doc: PlanDocument, held: DocItem | null, texts: readonly string[]): Blocker[] {
  if (blockingSides(texts).size === 0) return [];
  const unnamed = texts.some((text) => text.includes(" in the way of "));
  // by the same name as a blocked one: a tier the item has already fills that mod
  const has = new Set((held?.mods ?? []).flatMap((m) => (m.kind === "mod" && m.wanted ? [shortMod(blockedName(doc, m.label))] : [])));
  return blockersOf(doc).filter((b) => texts.some((text) => text.includes(`blocking ${b.blocked}`)) || (unnamed && !has.has(b.blocked)));
}

export function BlockerKey({ doc, held, texts }: { doc: PlanDocument; held: DocItem | null; texts: readonly string[] }) {
  const shown = blockersShown(doc, held, texts);
  if (shown.length === 0) return null;
  return (
    <div className="text-xs text-neutral-400">
      <p>A mod blocks a wanted one when it reads:</p>
      <ul aria-label="blocking mods">
        {shown.map((b) => (
          <li key={b.blocked}>
            <span className="text-neutral-200">{b.reads.join(" or ")}</span> blocks {b.blocked}
          </li>
        ))}
      </ul>
    </div>
  );
}
