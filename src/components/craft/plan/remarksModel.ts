import type { PlanDocument } from "../../../core/craft/engine/planDocument";

/**
 * The plan's caveats as a player may read them. The developer ones quote how the engine found things
 * out, shares of players among them, so none of those reaches the screen.
 */
export interface Caveats {
  notes: string[];
  assumptions: string[];
  leftOut: string[];
}

export function caveatsOf(doc: PlanDocument): Caveats {
  const { remarks } = doc;
  // older documents do not say who a note is for, and their notes carry those shares
  if (!remarks) return { notes: [], assumptions: [...doc.assumptions], leftOut: [...doc.leftOut] };
  const forPlayer = (about: (typeof remarks)[number]["about"]): string[] => remarks.filter((r) => r.audience === "player" && r.about === about).map((r) => r.text);
  return { notes: forPlayer("note"), assumptions: forPlayer("assumption"), leftOut: forPlayer("left-out") };
}

type CloseCall = NonNullable<PlanDocument["closeCalls"]>[number];

const changed = (c: CloseCall): string => {
  if (!c.changes) return `then ${c.start}, ${c.first}`;
  const parts = [
    ...(c.changes.includes("start") ? [`buy a ${c.start}`] : []),
    ...(c.changes.includes("first-action") ? [`start with ${c.first}`] : []),
    ...(c.changes.includes("verdict") ? ["the advice changes"] : []),
  ];
  return `then ${parts.join(", ")}`;
};

export function closeCallLines(doc: PlanDocument): string[] {
  const { closeCalls } = doc;
  if (closeCalls === null) return ["Not checked whether a small change would give another answer."];
  if (closeCalls.length === 0) return ["Odds halved or doubled and the open rules read the other way give the same start and first step."];
  // the engine's own verdict sentence is not repeated: it speaks to the engine's readers
  return closeCalls.map((c) => `${c.plain ?? c.label}: ${changed(c)}`);
}
