"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { z } from "zod/v3";
import type { Money, MoneyRates } from "../../core/craftBudgetPick";
import { usePersistedChoice } from "../ui/usePersistedChoice";
import type { CraftBudget } from "./cost/useCraftBudget";
import { useCraftMargins } from "./CraftMarginsContext";
import { manualPricesSchema, quoteRecipe, type ManualLeg, type ManualPrices, type RecipeQuote } from "./craftQuote";
import type { RecipeView } from "./craftView";

/** League → recipe key → the player's own prices: a price from one economy means nothing in another. */
const manualStoreSchema = z.record(z.string(), z.record(z.string(), manualPricesSchema));
type ManualStore = z.infer<typeof manualStoreSchema>;
const EMPTY_STORE: ManualStore = {};
const NO_PRICES: Record<string, ManualPrices> = {};
const NO_RATES: MoneyRates = { exaltPerDivine: null, chaosPerDivine: null };

interface CraftQuotesState {
  rates: MoneyRates;
  /** The one craft budget, the same as in "My item, what now?". */
  budget: CraftBudget;
  manual: Record<string, ManualPrices>;
  setManual: (key: string, leg: ManualLeg, price: Money | null) => void;
  /** Craft-to-sell recipes only: a craft-to-use one has no sale. */
  quotes: RecipeQuote[];
  /** A fresh object per request, so opening the same recipe twice scrolls twice. */
  openRequest: { key: string } | null;
  openRecipe: (key: string) => void;
}

const CraftQuotesCtx = createContext<CraftQuotesState | null>(null);

/** Kept per account: two people can share a browser. */
function useManualPrices(userId: number, league: string | null) {
  const [store, setStore] = usePersistedChoice(`craft.manualPrices:${userId}`, manualStoreSchema, EMPTY_STORE);
  const manual = (league != null ? store[league] : undefined) ?? NO_PRICES;
  const setManual = useCallback(
    (key: string, leg: ManualLeg, price: Money | null) => {
      if (league == null) return; // no recipe is on screen before the league is known
      const next = { ...manual[key], [leg]: price ? { ...price, at: Date.now() } : undefined };
      setStore({ ...store, [league]: { ...manual, [key]: next } });
    },
    [league, store, manual, setStore],
  );
  return { manual, setManual };
}

/** The budget, the player's own prices and every recipe quoted with them, shared by the Craft tab's panels. */
export function CraftQuotesProvider({ userId, budget, children }: { userId: number; budget: CraftBudget; children: ReactNode }) {
  const { data } = useCraftMargins();
  const { manual, setManual } = useManualPrices(userId, data?.computedLeague ?? null);
  const [openRequest, setOpenRequest] = useState<{ key: string } | null>(null);
  const openRecipe = useCallback((key: string) => setOpenRequest({ key }), []);
  const rates = useMemo<MoneyRates>(() => (data ? { exaltPerDivine: data.exaltPerDivine, chaosPerDivine: data.chaosPerDivine } : NO_RATES), [data]);
  const quotes = useMemo(
    () => (data?.recipes ?? []).filter((r) => r.purpose === "sell").map((r) => quoteRecipe(r, manual[r.key], rates, Date.now())),
    [data, manual, rates],
  );
  const value = useMemo(
    () => ({ rates, budget, manual, setManual, quotes, openRequest, openRecipe }),
    [rates, budget, manual, setManual, quotes, openRequest, openRecipe],
  );
  return <CraftQuotesCtx.Provider value={value}>{children}</CraftQuotesCtx.Provider>;
}

export function useCraftQuotes(): CraftQuotesState {
  const state = useContext(CraftQuotesCtx);
  if (!state) throw new Error("useCraftQuotes must be used inside <CraftQuotesProvider>");
  return state;
}

export function useRecipeQuote(r: RecipeView): RecipeQuote {
  const { manual, rates } = useCraftQuotes();
  return useMemo(() => quoteRecipe(r, manual[r.key], rates, Date.now()), [r, manual, rates]);
}
