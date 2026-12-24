import { z } from "zod/v3";
import { movedPatchUrlSchema, officialNotesUrlSchema, PATCH_VERSION_RE } from "../sources/patchNotes/contracts";
import {
  patchSummarySchema,
  SUMMARY_STATUSES,
  type ReviewHint,
  type SummaryKind,
  type SummaryStatus,
} from "../sources/patchNotes/summaryContract";

/** /api/patches contracts. Pure — the Patches tab parses every response with these. */

export const patchSummaryStateSchema = z.object({
  status: z.enum(SUMMARY_STATUSES),
  // model / prompt version / summarized-at stay in patch_summary for operators; the UI never shows them.
  truncated: z.boolean(),
  /** The last good summary; kept while an edited thread is re-summarized. */
  data: patchSummarySchema.nullable(),
  /** Owner-only failure detail; members see a generic state. */
  error: z.string().nullable(),
});
export type PatchSummaryState = z.infer<typeof patchSummaryStateSchema>;

export const patchReviewSchema = z.enum(["pending", "no_gameplay_impact", "data_refreshed"]).nullable();
export type PatchReview = z.infer<typeof patchReviewSchema>;

export const patchListItemSchema = z.object({
  threadId: z.number().int().positive(),
  title: z.string(),
  versionText: z.string(),
  publishedAt: z.string().nullable(),
  publishedText: z.string(),
  sourceUrl: z.string().url(),
  bodyValid: z.boolean(),
  /** Set when GGG's forum post only points at the new Patch Notes site (pathofexile2.com). */
  movedUrl: movedPatchUrlSchema.nullable(),
  /** Whose text is stored: GGG's forum post, the owner's paste or the poe2db mirror. */
  textSource: z.enum(["forum", "owner-paste", "poe2db"]).nullable(),
  /** The page the stored text was read on. */
  textUrl: z.string().url().nullable(),
  /** The date is when the notes were found, not a known release day. */
  publishedApproximate: z.boolean(),
  /** Owner only; null for members. */
  review: patchReviewSchema,
  /** null = no job: the thread has no stored body (older than the watched range, or unparseable). */
  summary: patchSummaryStateSchema.nullable(),
});
export type PatchListItem = z.infer<typeof patchListItemSchema>;

/** One version: its notes, the other threads of the version and what poe2db knows about it. */
export const patchCardSchema = z.object({
  key: z.string(),
  version: z.string(),
  main: patchListItemSchema,
  related: z.array(patchListItemSchema),
  /** Hotfix sections contained in the stored text of `main`. */
  hotfixes: z.array(z.string()),
  /** Hotfix sections on the poe2db page that the stored text lacks (an older paste). */
  newerOnWiki: z.array(z.string()),
  wikiUrl: z.string().url().nullable(),
});
export type PatchCardData = z.infer<typeof patchCardSchema>;

export const patchesResponseSchema = z.object({
  cards: z.array(patchCardSchema),
  /** Pass as ?before= for the next (older) page; null when this page was the last. */
  nextBefore: z.string().nullable(),
  canResummarize: z.boolean(),
});
export type PatchesResponse = z.infer<typeof patchesResponseSchema>;

export const patchDetailSchema = patchListItemSchema.extend({
  headings: z.array(z.string()),
  listItems: z.array(z.string()),
  bodyText: z.string().nullable(),
});
export type PatchDetail = z.infer<typeof patchDetailSchema>;

export const PATCHES_PAGE_MAX = 50;

export const patchesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(PATCHES_PAGE_MAX).default(20),
  /** The key of the last card shown. */
  before: z.string().min(1).max(60).optional(),
});

export const patchThreadIdSchema = z.coerce.number().int().positive();

/** Owner paste box. The text cap is well above the largest league-launch notes. */
export const PASTE_TEXT_MAX_CHARS = 200_000;
export const PASTE_BODY_MAX_BYTES = 1_000_000;

export const pastePatchSchema = z.object({
  version: z.string().trim().regex(PATCH_VERSION_RE, "version looks like 1.0.1 or 1.0.1b").max(40),
  link: officialNotesUrlSchema,
  /** When the notes came out; price impact is measured from it. Left out = today, or unchanged on a re-paste. */
  publishedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    // one day of slack: the owner's local date can be ahead of UTC
    .refine((day) => !Number.isNaN(Date.parse(day)) && Date.parse(day) <= Date.now() + 86_400_000, "published date is in the future")
    .optional(),
  text: z.string().trim().min(40, "paste the whole patch notes text").max(PASTE_TEXT_MAX_CHARS),
});
export type PastePatchRequest = z.infer<typeof pastePatchSchema>;

export const pastePatchResponseSchema = z.object({ threadId: z.number().int().positive(), updated: z.boolean() });
export type PastePatchResponse = z.infer<typeof pastePatchResponseSchema>;

export const patchActionSchema = z.object({ action: z.literal("resummarize") });

export const resummarizeResponseSchema = z.object({ status: z.literal("queued") });

const GROUP_LABEL: Record<SummaryKind, string> = {
  economy: "Economy & trade",
  crafting: "Crafting",
  loot: "Loot & drops",
  balance: "Balance",
  bugfix: "Bug fixes",
  other: "Other",
};

export function groupLabel(kind: SummaryKind): string {
  return GROUP_LABEL[kind];
}

const REVIEW_HINT_LABEL: Record<ReviewHint, string> = {
  likely_no_gameplay_impact: "AI: likely no gameplay impact",
  likely_game_data_change: "AI: likely game-data change",
  unclear: "AI: impact unclear",
};

export function reviewHintLabel(hint: ReviewHint): string {
  return REVIEW_HINT_LABEL[hint];
}

const REVIEW_LABEL: Record<Exclude<PatchReview, null>, string> = {
  pending: "review pending",
  no_gameplay_impact: "reviewed: no gameplay impact",
  data_refreshed: "reviewed: game data refreshed",
};

export function reviewLabel(review: Exclude<PatchReview, null>): string {
  return REVIEW_LABEL[review];
}
