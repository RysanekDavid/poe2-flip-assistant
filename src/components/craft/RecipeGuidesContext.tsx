"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { RecipeGuides } from "../../core/craftGuides";
import { recipePreviewsResponseSchema, type ResolvedPreview } from "../../core/itemView";
import type { RecipeView } from "./craftView";

/** The /api/craft/guides payload every Craft recipe panel renders from. */
export type GuidesResponse = Omit<RecipeGuides, "recipes"> & {
  computedLeague: string;
  exaltPerDivine: number | null;
  recipes: RecipeView[];
};

/** The guides route's own body: its rows come without the item previews. */
type GuidesBody = RecipeGuides & { computedLeague: string; exaltPerDivine: number | null; error?: string };

interface RecipeGuidesState {
  data: GuidesResponse | null;
  error: string | null;
  /** Why there are no item previews; prices are unaffected. */
  previewError: string | null;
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

const RecipeGuidesCtx = createContext<RecipeGuidesState | null>(null);

const POLL_MS = 60_000;

/** One poller for the recipe view; the material prices are all that moves between deploys. */
export function RecipeGuidesProvider({ children }: { children: ReactNode }) {
  const [body, setBody] = useState<GuidesBody | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = (): void => {
      fetch("/api/craft/guides")
        .then(async (response) => {
          const next = (await response.json()) as GuidesBody;
          if (!response.ok || next.error) throw new Error(next.error ?? `craft data failed (${response.status})`);
          setBody(next);
          setError(null);
        })
        .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    };
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, []);

  const { previews, previewError } = usePreviews();
  const data = useMemo(
    () => (body ? { ...body, recipes: body.recipes.map((r) => ({ ...r, preview: previews?.[r.key] ?? null })) } : null),
    [body, previews],
  );
  const value = useMemo(() => ({ data, error, previewError }), [data, error, previewError]);
  return <RecipeGuidesCtx.Provider value={value}>{children}</RecipeGuidesCtx.Provider>;
}

/** Shared recipe data; throws when a panel is rendered outside the provider (a wiring bug that
 *  would otherwise show as a silently empty panel). */
export function useRecipeGuides(): RecipeGuidesState {
  const state = useContext(RecipeGuidesCtx);
  if (!state) throw new Error("useRecipeGuides must be used inside <RecipeGuidesProvider>");
  return state;
}
