import type { PatchListItem } from "../../lib/patchesContract";

/** The card's date; "≈" marks the day the notes were found rather than released. */
export function publishedLabel(patch: PatchListItem): string {
  if (patch.publishedAt == null) return patch.publishedText;
  const date = new Date(patch.publishedAt);
  if (Number.isNaN(date.getTime())) return patch.publishedText;
  const text = date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  return patch.publishedApproximate ? `≈ ${text}` : text;
}
