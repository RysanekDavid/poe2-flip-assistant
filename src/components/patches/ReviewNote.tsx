import { reviewHintLabel, reviewLabel, type PatchListItem } from "../../lib/patchesContract";
import { Tooltip } from "../ui/Tooltip";

/**
 * Owner review state, deliberately quiet; the AI's hint rides in the tooltip. The thread id is what
 * `patch:review --thread` takes, and mirrored or pasted notes have no forum page to read it from.
 */
export function ReviewNote({ patch }: { patch: PatchListItem }) {
  if (!patch.review) return null;
  const data = patch.summary?.data;
  const hint = data ? ` ${reviewHintLabel(data.review_hint)}: ${data.review_reason}` : "";
  return (
    <Tooltip tip={`Owner review state (patch:review) — the AI hint never changes it.${hint}`} align="end">
      <span className="text-neutral-500">
        {reviewLabel(patch.review)} · thread {patch.threadId}
      </span>
    </Tooltip>
  );
}
