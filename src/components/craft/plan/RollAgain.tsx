import type { DocStep } from "../../../core/craft/engine/planDocument";

interface Props {
  step: DocStep;
  /** Only while following along: the orbs used on the bow in hand, so the session counts them. */
  counter?: { used: number; onUse: () => void };
}

/** A bow about to be sold whose numbers are worth rolling again: below which damage, by its mods. */
export function RollAgain({ step, counter }: Props) {
  const roll = step.rollAgain;
  if (!roll) return null;
  const [first] = roll.rules;
  const common = first!.when.filter((w) => roll.rules.every((r) => r.when.includes(w)));
  return (
    <div role="note" className="space-y-1 rounded-md border border-amber-400/50 bg-amber-400/5 px-3 py-2 text-sm text-neutral-200">
      <p className="font-semibold">
        Before you list it: use a {roll.material.label} again while its physical damage per second is below the number here.
      </p>
      {common.length > 0 && <p className="text-xs text-neutral-300">For a bow with {common.join(" and ")}:</p>}
      <ul className="list-disc pl-5 text-sm">
        {roll.rules.map((rule, i) => {
          const rest = rule.when.filter((w) => !common.includes(w));
          return (
            <li key={i}>
              below <strong className="tabular-nums">{Math.round(rule.below)}</strong>
              {rest.length > 0 && ` with ${rest.join(" and ")}`}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-neutral-400">The number is the one the trade site shows: at 20% quality, runes in. A bow none of these lines fits is sold as it is.</p>
      {counter && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" onClick={counter.onUse} className="min-h-11 rounded-md border border-amber-400/60 px-3 text-sm font-medium text-amber-100 hover:bg-amber-400/10">
            I used one {roll.material.label}
          </button>
          <span className="text-xs text-neutral-300">
            Used on this bow: {counter.used}.{counter.used > 0 && " Back takes one off."}
          </span>
        </div>
      )}
    </div>
  );
}
