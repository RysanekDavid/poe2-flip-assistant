"use client";

import { useEffect, useRef } from "react";
import { Undo2 } from "lucide-react";
import { z } from "zod/v3";
import type { ServedPlan } from "../../../../lib/craftPlanContract";
import { usePersistedChoice } from "../../../ui/usePersistedChoice";
import type { DocStart } from "../answerModel";
import { planKey } from "../choiceModel";
import { contextOf } from "../docItemView";
import { stepList, stepTitle } from "../stepModel";
import { Tally } from "./Tally";
import { replay, walkSchema, type Walked, type WalkEvent } from "./walkModel";
import { WalkCard } from "./WalkCard";

/** The plan one card at a time, for reading beside the game. */

const CRUMBS = 6;

/** The presses, and which solve of the plan they were made on: a newer one has other steps. */
const savedSchema = z.object({ createdAt: z.string(), events: walkSchema });
type Saved = z.infer<typeof savedSchema> | null;
const storedSchema = savedSchema.nullable();

/** What a saved walk means for the plan now on screen. */
export function resumed(saved: Saved, createdAt: string): { events: WalkEvent[]; restarted: boolean } {
  if (!saved) return { events: [], restarted: false };
  if (saved.createdAt === createdAt) return { events: saved.events, restarted: false };
  // nothing was pressed on the old one, so there is no progress to speak of
  return { events: [], restarted: saved.events.length > 0 };
}

function Trail({ plan, walked }: { plan: ServedPlan; walked: Walked }) {
  if (walked.trail.length === 0) return null;
  const byId = new Map(plan.document.plan!.steps.map((s) => [s.id, s]));
  const shown = walked.trail.slice(-CRUMBS);
  return (
    <ol aria-label="done to this base" className="flex flex-wrap items-center gap-x-1.5 text-xs text-neutral-400">
      {walked.trail.length > shown.length && <li>{walked.trail.length - shown.length} earlier →</li>}
      {shown.map((done, i) => (
        <li key={walked.trail.length - shown.length + i}>
          {stepTitle(byId.get(done.stepId)!, plan.document.mode)}
          {i < shown.length - 1 && " →"}
        </li>
      ))}
    </ol>
  );
}

/** The walk, saved per plan, and focus on the new card after a press. */
function useWalk(plan: ServedPlan) {
  const { createdAt } = plan.document;
  // one entry per goal and league, so a newer solve writes over the old one instead of piling up
  const [saved, setSaved] = usePersistedChoice<Saved>(`craft-walk:${planKey(plan.document)}`, storedSchema, null);
  const { events, restarted } = resumed(saved, createdAt);
  const card = useRef<HTMLHeadingElement>(null);
  // only a press moves focus: a walk read back from storage must not pull the page down
  const pressed = useRef(false);
  useEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    card.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView({ block: "start" });
  }, [saved]);
  const set = (next: WalkEvent[]): void => {
    pressed.current = true;
    setSaved({ createdAt, events: next });
  };
  return { events, restarted, card, set };
}

export function Restarted() {
  return (
    <p role="status" className="rounded-md border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">
      This plan was worked out again since you last followed it, and its steps changed. The session starts over.
    </p>
  );
}

export function FollowAlong({ plan, start }: { plan: ServedPlan; start: DocStart }) {
  const solved = plan.document.plan!;
  const context = contextOf(plan.document, start);
  const { events, restarted, card, set } = useWalk(plan);
  const walked = replay(solved, context, events);
  return (
    <div className="space-y-2">
      {restarted && <Restarted />}
      <Tally plan={plan} walked={walked} onReset={() => set([])} />
      <Trail plan={plan} walked={walked} />
      <WalkCard
        ref={card}
        plan={plan}
        context={context}
        walked={walked}
        numberOf={stepList(solved).numberOf}
        onMove={(event) => set([...walked.events, event])}
        onNewBase={() => set([...walked.events, { kind: "base" }])}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={walked.events.length === 0} onClick={() => set(walked.events.slice(0, -1))} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-line px-4 text-sm text-neutral-200 disabled:opacity-40">
          <Undo2 aria-hidden className="h-4 w-4" />
          Back
        </button>
        {walked.at.kind === "step" && walked.trail.length > 0 && !start.owned && (
          <button type="button" onClick={() => set([...walked.events, { kind: "base" }])} className="min-h-11 rounded-md border border-line px-4 text-sm text-neutral-300">
            Start over with a new base
          </button>
        )}
      </div>
    </div>
  );
}
