"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { RecipeView } from "./craftView";
import { recipePreviewsResponseSchema, type ResolvedPreview } from "../../core/itemView";
import type { HotInfo } from "../../core/craftDemand/hot";
import type { AuditStatus } from "../../core/craftProvenance/schema";
import type { CraftScanner } from "../../lib/craftScannerContract";

/** The /api/craft/margins payload every Craft-tab panel renders from. */
export interface MarginsResp {
  enabled: boolean;
  computedLeague: string;
  intervalMin: number;
  canRefresh: boolean; // owner: may queue a re-price while the scanner works
  scanner: CraftScanner; // why recipes are not being priced, when they are not
  exaltPerDivine: number | null;
  chaosPerDivine: number | null;
  icons: Record<string, string>;
  audit: AuditStatus; // is the committed recipe audit built from the game data the app runs on
  hot: HotInfo; // the classes a recipe can be hot for, and how old that is
  recipes: RecipeView[];
  rank: { picks: string[]; nearMisses: string[]; unpriced: string[] }; // recipe keys, best first (craftRank)
  error?: string;
}

/** The margins route's own body: its rows come without the item previews. */
type MarginsBody = Omit<MarginsResp, "recipes"> & { recipes: Omit<RecipeView, "preview">[] };

interface CraftMarginsState {
  data: MarginsResp | null;
  error: string | null;
  /** Why there are no item previews; prices are unaffected. */
  previewError: string | null;
  reload: () => void;
}

/** The previews change only with a deploy, so they are fetched once, not polled. */
function usePreviews(): { previews: Record<string, ResolvedPreview> | null; previewError: string | null } {
  const [previews, setPreviews] = useState<Record<string, ResolvedPreview> | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/craft/previews")
      .then(async (response) => {
        if (!response.ok) throw new Error(`item previews failed (${response.status})`);
        return recipePreviewsResponseSchema.parse(await response.json()).previews;
      })
      .then(setPreviews)
      .catch((e: unknown) => {
        console.error("[craft] item previews", e);
        setPreviewError(e instanceof Error ? e.message : String(e));
      });
  }, []);
  return { previews, previewError };
}

const CraftMarginsCtx = createContext<CraftMarginsState | null>(null);

const POLL_MS = 60_000;

/**
 * ONE poller for the whole Craft tab. Top picks + four domain windows each used to poll the same
 * endpoint every minute (5 identical requests); they now share this provider's single fetch.
 */
export function CraftMarginsProvider({ children }: { children: ReactNode }) {
  const [body, setBody] = useState<MarginsBody | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    fetch("/api/craft/margins")
      .then(async (response) => {
        const body = (await response.json()) as MarginsBody;
        if (!response.ok || body.error) throw new Error(body.error ?? `craft data failed (${response.status})`);
        return body;
      })
      .then((body) => {
        setBody(body);
        setError(null);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    reload();
    const t = setInterval(reload, POLL_MS);
    return () => clearInterval(t);
  }, [reload]);

  const { previews, previewError } = usePreviews();
  const data = useMemo(
    () => (body ? { ...body, recipes: body.recipes.map((r) => ({ ...r, preview: previews?.[r.key] ?? null })) } : null),
    [body, previews],
  );
  const value = useMemo(() => ({ data, error, previewError, reload }), [data, error, previewError, reload]);
  return <CraftMarginsCtx.Provider value={value}>{children}</CraftMarginsCtx.Provider>;
}

/** Shared craft-margin data; throws when a panel is rendered outside the provider (a wiring bug
 *  that would otherwise show as a silently empty panel). */
export function useCraftMargins(): CraftMarginsState {
  const state = useContext(CraftMarginsCtx);
  if (!state) throw new Error("useCraftMargins must be used inside <CraftMarginsProvider>");
  return state;
}
