import type { DocItem, DocStep } from "../../../core/craft/engine/planDocument";
import { diffItems } from "../../ui/item/itemDiff";
import { itemView, type ItemContext } from "./docItemView";
import type { ItemView } from "../../../core/itemView";
import { ruleText } from "./plainNames";
import { shownOutcome, type DocOutcome } from "./stepModel";

/**
 * What a step can give. Where the engine says where one use leads over every item of the step, each
 * line is a situation to look for; older documents only list what the one item shown can give.
 */

export interface ResultRow {
  chance: number;
  words: string;
  next: DocOutcome["next"];
  /** What "after" shows; null when the document has no such item. */
  item: DocItem | null;
  /** False where the item is borrowed from a step that covers several, so it may not be the player's. */
  exact: boolean;
  /** The engine's rule for where this leads; what a line may say of every item it covers. */
  when: string;
  /** True where the rule writes out the one item, so the shown one says everything. */
  single: boolean;
  /** The line of an unwanted mod that tells this result from one worded the same; null where none is needed. */
  reads: string | null;
}

/** What went into the sockets, or that their count changed with nothing put in. */
function socketChange(before: ItemView, after: ItemView): string[] {
  const left = [...before.augments];
  const put = after.augments.filter((name) => {
    const at = left.indexOf(name);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  if (put.length > 0) return [...new Set(put)].map((name) => `+ ${name}${put.filter((n) => n === name).length > 1 ? ` ×${put.filter((n) => n === name).length}` : ""}`);
  return after.sockets !== before.sockets || after.augments.length !== before.augments.length ? ["sockets change"] : [];
}

/** The change in words, so results can be told apart without opening each. */
export function changeText(step: DocStep, outcome: DocOutcome, context: ItemContext): string {
  const before = itemView(step.item, context);
  const after = itemView(outcome.item, context);
  const diff = diffItems(before, after);
  const parts = [
    ...after.lines.filter((l) => diff.fresh.has(l.key)).map((l) => `+ ${l.text}${l.origin === "fractured" ? " (fractured)" : ""}`),
    // a reveal or a reforge always uses up its placeholder, so saying so adds nothing
    ...diff.gone.filter((l) => !/^(unrevealed|mark)\|/.test(l.key)).map((l) => `− ${l.text}`),
    ...socketChange(before, after),
  ];
  if (parts.length > 0) return parts.join(", ");
  return before.rarity === after.rarity ? "no change to the mods" : `becomes ${after.rarity.toLowerCase()}`;
}

type Lead = NonNullable<DocStep["leads"]>[number];

function itemOf(step: DocStep, lead: Lead, byId: ReadonlyMap<string, DocStep>): Pick<ResultRow, "item" | "exact"> {
  const { stepId, stop, label } = lead.next;
  // a result with neither a step nor a stop could be matched to the wrong item by its next orb alone
  if (stepId === null && stop === null) return { item: null, exact: false };
  const same = step.outcomes.find((o) => o.next.stepId === stepId && o.next.label === label);
  if (same) return { item: same.item, exact: true };
  const target = stepId === null ? undefined : byId.get(stepId);
  return { item: target?.item ?? null, exact: target !== undefined && (target.group?.items ?? 1) <= 1 };
}

/**
 * A rule that writes out one item ("rare: ... + a prefix that blocks ...") says what every mod of it
 * blocks. A count of items is no such promise: more can reach a step than its walks brought there.
 */
export const describesItem = (rule: string): boolean => /^(normal|magic|rare): /i.test(rule);

/** What the game prints on the unwanted mods the document can name; the sentence on a result says only "unwanted". */
const printed = (item: DocItem | null): string[] =>
  (item?.mods ?? []).flatMap((m) => (m.kind === "mod" && !m.wanted && m.options[0] ? [m.options[0].text.split("\n").join(" / ")] : []));

/**
 * Results worded the same are told apart by what the unwanted mods read. Where the document shows no
 * difference the player cannot act on two lines, so those that end alike are one, leading where it
 * most often does.
 */
function toldApart(rows: ResultRow[]): ResultRow[] {
  return rows.flatMap((row) => {
    const group = rows.filter((other) => other.words === row.words);
    if (group.length === 1) return [row];
    const all = group.map((r) => printed(r.item));
    const own = (lines: string[]): string => lines.filter((line) => !all.every((other) => other.includes(line))).join("; ");
    if (all.some((lines) => own(lines) !== "")) return [{ ...row, reads: own(printed(row.item)) || null }];
    const same = group.filter((r) => r.next.stop === row.next.stop);
    return row === same[0] ? [{ ...row, chance: same.reduce((n, r) => n + r.chance, 0) }] : [];
  });
}

export function resultRows(step: DocStep, byId: ReadonlyMap<string, DocStep>, context: ItemContext): ResultRow[] {
  if (!step.leads) return step.outcomes.map((o) => ({ chance: o.chance, words: changeText(step, o, context), next: o.next, item: o.item, exact: true, when: "", single: true, reads: null }));
  return toldApart(
    step.leads.map((lead) => ({
      chance: lead.chance,
      words: lead.next.stepId === step.id ? "It still fits this step" : ruleText(lead.when),
      next: lead.next,
      reads: null,
      when: ruleText(lead.when),
      single: describesItem(lead.when),
      ...itemOf(step, lead, byId),
    })),
  );
}

/** The row "after" opens on: the one that goes where the route goes, else the likeliest. */
export function firstRow(step: DocStep, rows: readonly ResultRow[]): number {
  if (!step.leads) return shownOutcome(step);
  const hoped = step.outcomes[shownOutcome(step)]?.next.stepId;
  return Math.max(0, rows.findIndex((r) => hoped != null && r.next.stepId === hoped));
}
