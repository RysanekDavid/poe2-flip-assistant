import type { DocStep } from "../../../core/craft/engine/planDocument";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { assumedUsed, isSteady, steadyText, triedRange, unsteady } from "./assumedModel";

export const NOTE = "rounded-md border border-amber-500/40 bg-amber-950/30 px-2.5 py-1.5 text-xs text-amber-200";

/** A warning only where the guess could change the move; otherwise a quiet line. */
export function GuessNote({ step, plan }: { step: DocStep; plan: ServedPlan }) {
  const guessed = assumedUsed(plan.document).filter((a) => step.action?.materials.some((m) => m.id === a.id));
  const open = unsteady(guessed);
  return (
    <>
      {open.length > 0 && <p className={NOTE}>Nobody has priced {open.map((a) => a.label).join(", ")}: check what it costs before you use it.</p>}
      {guessed.filter(isSteady).map((a) => (
        <p key={a.id} className="text-xs text-neutral-400" title={steadyText(a, plan.exaltPerDivine)}>
          Nobody has priced {a.label}. The advice holds at any price from {triedRange(a.tried!, plan.exaltPerDivine)}.
        </p>
      ))}
    </>
  );
}
