import { TriangleAlert } from "lucide-react";
import type { ServedPlan } from "../../../lib/craftPlanContract";
import { ageText, planAge } from "./ageModel";

/** What makes the whole plan unsafe to spend on, said above the answer. */
export function PlanWarnings({ plan, currentLeague, nowMs }: { plan: ServedPlan; currentLeague: string; nowMs: number }) {
  const { document: doc } = plan;
  const age = planAge(doc, nowMs, plan.leagueStartMs);
  const otherLeague = doc.league !== currentLeague;
  if (!age.stale && !otherLeague) return null;
  return (
    <div role="alert" className="flex gap-2 rounded-lg border border-amber-500/50 bg-amber-950/30 px-3 py-2 text-sm text-amber-100">
      <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
      <div className="min-w-0 space-y-1">
        {otherLeague && (
          <p>
            This plan was priced in {doc.league}, not {currentLeague}. Its prices do not apply here.
          </p>
        )}
        {age.stale && (
          <p>
            Old prices: {age.groups.filter((g) => g.ageMs > g.limitMs).map((g) => `${g.label.toLowerCase()} are ${ageText(g.ageMs)} old`).join(", ")}. Check the prices yourself
            before you spend.
          </p>
        )}
      </div>
    </div>
  );
}
