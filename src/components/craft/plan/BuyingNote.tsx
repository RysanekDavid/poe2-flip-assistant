import type { ServedPlan } from "../../../lib/craftPlanContract";
import { adviceOf, bowsOf, notCounted, referenceLines, unaskedText, type Advice } from "./buyingModel";

const TONE: Record<Advice["kind"], string> = {
  buy: "border-sky-400/60 bg-sky-950/40 text-sky-100",
  craft: "border-emerald-500/50 bg-emerald-950/30 text-emerald-100",
  "not-measured": "border-line bg-neutral-950/60 text-neutral-200",
};

/** The bows a goal plan speaks of, side by side where there is room. */
export function Bows({ plan, wide = false }: { plan: ServedPlan; wide?: boolean }) {
  const bows = bowsOf(plan.document, plan.exaltPerDivine);
  if (bows.length === 0) return null;
  const note = notCounted(plan.document);
  return (
    <div className="space-y-1">
      <dl className={`grid gap-1.5 ${wide ? "sm:grid-cols-2" : ""}`}>
        {bows.map((bow) => (
          <div key={bow.name} className="min-w-0 rounded-md border border-line bg-neutral-950/60 px-2.5 py-1.5 text-neutral-300">
            <dt className="text-xs text-neutral-400">{bow.name}</dt>
            <dd className="text-sm font-semibold tabular-nums text-neutral-100">{bow.cost}</dd>
            {bow.together && <dd className="text-xs tabular-nums">{bow.together}</dd>}
            {bow.dps && <dd className="text-xs">{bow.dps}</dd>}
            {bow.limit && <dd className="text-xs">{bow.limit}</dd>}
          </div>
        ))}
      </dl>
      {note && <p className="text-xs text-amber-200">{note}</p>}
    </div>
  );
}

interface NoteProps {
  plan: ServedPlan;
  nowMs: number;
  prices?: boolean;
  /** True under a headline that already says to buy, so it is not said twice. */
  headlined?: boolean;
}

/** Buy or craft, said first; with `prices`, also the bows compared and, folded, what that rests on. */
export function BuyingNote({ plan, nowMs, prices = false, headlined = false }: NoteProps) {
  const doc = plan.document;
  const advice = adviceOf(doc, plan.exaltPerDivine);
  if (!advice) return null;
  // said with the advice to buy: it is the thing to check before money changes hands
  const check = advice.kind === "buy" ? unaskedText(doc, plan.exaltPerDivine) : null;
  return (
    <div className={`space-y-1.5 rounded-md border px-3 py-2 text-sm ${TONE[advice.kind]}`}>
      {!(headlined && advice.kind === "buy") && <p className="font-semibold">{advice.text}</p>}
      {check && <p className="text-amber-200">{check}</p>}
      {prices && (
        <>
          <Bows plan={plan} wide />
          <details className="text-xs text-neutral-300">
            <summary className="min-h-8 cursor-pointer py-2 text-neutral-300 hover:text-neutral-100">What bows like it are asked at</summary>
            <ul className="list-disc space-y-0.5 pl-4">
              {referenceLines(doc, plan.exaltPerDivine, nowMs).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="mt-1 text-neutral-400">These are asking prices, not sales.</p>
          </details>
        </>
      )}
    </div>
  );
}
