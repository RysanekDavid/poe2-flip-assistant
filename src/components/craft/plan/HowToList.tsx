import { MapPin } from "lucide-react";
import { Tooltip } from "../../ui/Tooltip";
import type { Instruction } from "./howToModel";

/** The clicks in order; where a bench or a Well is involved, a tap says where it stands. */
export function HowToList({ lines }: { lines: readonly Instruction[] }) {
  if (lines.length === 0) return null;
  return (
    <ol aria-label="how to do it" className="list-decimal space-y-1 pl-5 text-neutral-100">
      {lines.map((line) => (
        <li key={line.text}>
          {line.text}
          {line.where && (
            // on its own line at the left, so the bubble stays inside a phone's screen
            <span className="block">
              <Tooltip tip={line.where} align="start">
                <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded text-xs text-sky-300 underline decoration-dotted underline-offset-2">
                  <MapPin aria-hidden className="h-3.5 w-3.5" />
                  Where is it?
                </button>
              </Tooltip>
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
