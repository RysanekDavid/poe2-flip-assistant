"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { GuideStep } from "../../core/craftRecipes";
import type { ResolvedPreview } from "../../core/itemView";
import { flattenGuide } from "../../core/craftRetry";
import { ItemWindow } from "../ui/item/ItemWindow";
import { useRecipeGuides } from "./RecipeGuidesContext";
import { MatIcon, type RecipeView } from "./craftView";
import { showcaseStage, type Stage } from "./recipeStates";
import { LabelledItem } from "./StepItemsPanel";

/** The base you buy beside the finished item, and a stepper that walks the item through the guide. */

const PICKED = "border-amber-500/70 bg-amber-950/40 text-amber-100";
const IDLE = "border-neutral-800 bg-neutral-900/60 text-neutral-300 hover:border-neutral-600";

interface StepperProps {
  steps: ReadonlyArray<{ step: GuideStep }>;
  stage: Stage;
  onPick: (stage: Stage) => void;
  icons: Record<string, string>;
}

function StageButton({ picked, label, title, onPick, children }: { picked: boolean; label: string; title: string; onPick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={label}
      title={title}
      onClick={onPick}
      className={`flex min-h-12 min-w-12 flex-col items-center justify-center gap-0.5 rounded-md border px-2 py-1 text-xs tabular-nums ${picked ? PICKED : IDLE}`}
    >
      {children}
    </button>
  );
}

function Stepper({ steps, stage, onPick, icons }: StepperProps) {
  return (
    <div role="group" aria-label="the item after each step" className="flex flex-wrap items-stretch justify-center gap-1">
      <StageButton picked={stage === 0} label="the base you buy" title="the base you buy" onPick={() => onPick(0)}>
        Base
      </StageButton>
      {steps.map(({ step }, i) => (
        <StageButton key={i} picked={stage === i + 1} label={`item after step ${i + 1}`} title={step.do} onPick={() => onPick(i + 1)}>
          <span className="flex gap-0.5">
            {(step.mats ?? []).slice(0, 2).map((m) => (
              <MatIcon key={m.id} icon={icons[m.id] ?? null} size={6} />
            ))}
          </span>
          {i + 1}
        </StageButton>
      ))}
      <StageButton picked={stage === "finished"} label="the finished item" title="the finished item" onPick={() => onPick("finished")}>
        Finished
      </StageButton>
    </div>
  );
}

function Windows({ r, preview, stage }: { r: RecipeView; preview: ResolvedPreview; stage: Stage }) {
  const { base, exampleBase } = preview;
  const { shown, previous, label } = showcaseStage(preview, stage);
  return (
    <div className="grid items-start justify-center gap-3 md:grid-cols-[minmax(0,22rem)_auto_minmax(0,22rem)]">
      <LabelledItem label={exampleBase ? "base you buy (example)" : "base you buy"}>
        <ItemWindow item={base} liveIcon={r.heroIcon} />
      </LabelledItem>
      <ArrowRight aria-hidden className="h-6 w-6 rotate-90 self-center justify-self-center text-amber-500/70 md:rotate-0" />
      <LabelledItem label={label} tone="text-emerald-300">
        <ItemWindow item={shown} previous={previous} liveIcon={r.heroIcon} />
      </LabelledItem>
    </div>
  );
}

export function RecipeShowcase({ r, icons }: { r: RecipeView; icons: Record<string, string> }) {
  const [stage, setStage] = useState<Stage>("finished");
  const { previewError } = useRecipeGuides();
  const steps = flattenGuide(r.guide);
  if (!r.preview) {
    return (
      <p role="status" className={`text-center text-sm ${previewError ? "text-red-300" : "text-neutral-400"}`}>
        {previewError ? `item preview unavailable: ${previewError}` : "loading the item preview…"}
      </p>
    );
  }
  return (
    <section aria-label="the item, from base to finished" className="space-y-3">
      <Windows r={r} preview={r.preview} stage={stage} />
      <Stepper steps={steps} stage={stage} onPick={setStage} icons={icons} />
      {typeof stage === "number" && stage > 0 && <p className="text-center text-sm text-neutral-300">{steps[stage - 1]?.step.do}</p>}
    </section>
  );
}
