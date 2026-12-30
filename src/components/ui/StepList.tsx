import type { ReactNode } from "react";

export interface Step {
  id: string;
  body: ReactNode;
}

/** A short numbered "do this first" line; wraps to one step per row on a phone. */
export function StepList({ label, steps }: { label: string; steps: readonly Step[] }) {
  return (
    <ol aria-label={label} className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-neutral-300">
      {steps.map((s, i) => (
        <li key={s.id} className="inline-flex items-center gap-2">
          <span aria-hidden className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-xs font-semibold text-neutral-200">
            {i + 1}
          </span>
          <span>{s.body}</span>
        </li>
      ))}
    </ol>
  );
}
