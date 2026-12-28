import { TriangleAlert } from "lucide-react";
import { Tooltip } from "../../ui/Tooltip";

/** A move's warnings: losing the item or its mods stays spelled out, long caveats fold into a tip. */

const ALWAYS_VISIBLE = /corrupt|wiped|wipes|throws the magic mods away/i;
/** A warning this short is its own label. */
const SHORT_ENOUGH = 48;

const LABELS: ReadonlyArray<readonly [RegExp, string]> = [
  [/MODIFIER LEVEL/, "removes by hidden mod level"],
  [/whittled first/, "unrevealed mod goes first"],
  [/below this floor/, "item level below the orb's floor"],
  [/above 40%/, "unknown above 40% quality"],
  [/weighted bias/, "bias only, uses up quality"],
];

/** The visible stand-in for a warning, or null when the warning itself must be shown. */
export function warningLabel(text: string): string | null {
  if (ALWAYS_VISIBLE.test(text) || text.length <= SHORT_ENOUGH) return null;
  return LABELS.find(([pattern]) => pattern.test(text))?.[1] ?? "read before using";
}

export function MoveWarnings({ warnings }: { warnings: readonly string[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="flex flex-col items-start gap-0.5 text-xs text-red-400">
      {warnings.map((text) => {
        const label = warningLabel(text);
        return (
          <li key={text}>
            {label === null ? (
              text
            ) : (
              <Tooltip tip={text} align="start">
                <button type="button" className="inline-flex cursor-help items-center gap-1 underline decoration-dotted underline-offset-2">
                  <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
                  {label}
                </button>
              </Tooltip>
            )}
          </li>
        );
      })}
    </ul>
  );
}
