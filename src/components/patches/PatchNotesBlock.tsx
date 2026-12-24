import type { PatchListItem } from "../../lib/patchesContract";
import { PatchBody } from "./PatchBody";
import { PatchImpactPanel } from "./PatchImpactPanel";
import { PatchSummaryView } from "./PatchSummaryView";

/** One stored row's notes: summary (or the text itself), then the price impact. */
export function PatchNotesBlock({ patch }: { patch: PatchListItem }) {
  return (
    <>
      <PatchSummaryView patch={patch} />
      {/* keyed on the summary job: changed text re-queues it, which must refetch the body too */}
      {patch.bodyValid && (
        <PatchBody key={`${patch.threadId}:${patch.summary?.status}`} threadId={patch.threadId} initiallyOpen={!patch.summary?.data} />
      )}
      {(patch.bodyValid || patch.movedUrl === null) && <PatchImpactPanel threadId={patch.threadId} />}
    </>
  );
}
