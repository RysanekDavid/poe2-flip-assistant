"use client";

import { useEffect, useMemo, useState } from "react";
import { priceLabel, type MatInfoFn, type RecipeView } from "./craftView";
import { GuideRunner } from "./GuideRunner";
import { AttemptForm } from "./LogAttempt";
import { recipeStepItems, stepRoute } from "./recipeStates";
import { ShopScreen } from "./SessionShop";
import type { Screen } from "./SessionStep";

/**
 * Interactive craft session — the guide as a live companion you follow WHILE crafting, not a
 * text dump. Lives INLINE at the top of the expanded recipe card: shopping checklist (live unit
 * prices) → one big step at a time with "look for" targets, item-state checks and done/failed
 * branching → what you paid and got, into your craft log. Progress survives a refresh via
 * localStorage, so alt-tabbing from the game is safe.
 */

const LS_KEY = "craft-session";

interface Saved {
  recipeKey: string;
  domain: string; // owning domain window — only that window auto-reopens the session
  screen: Screen;
  // set only by sessions saved before the attempt was logged at the end instead of the start
  attemptId: number | null;
  bought?: string[]; // shopping-list ticks survive a refresh — buying happens across game sessions
}

export function loadSavedSession(): Saved | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch (error: unknown) {
    console.error("[craft-session] saved session is invalid", error);
    return null;
  }
}

export function clearSavedSession(): void {
  localStorage.removeItem(LS_KEY);
}

/** The session's screen, shopping ticks and, for an old saved one, its already-logged attempt. */
function useCraftSession(r: RecipeView) {
  const restored = useMemo(() => {
    const saved = typeof window !== "undefined" ? loadSavedSession() : null;
    return saved?.recipeKey === r.key ? saved : null;
  }, [r.key]);
  const [screen, setScreen] = useState<Screen>(restored?.screen ?? { kind: "shop" });
  const [attemptId, setAttemptId] = useState<number | null>(restored?.attemptId ?? null);
  const [bought, setBought] = useState<Set<string>>(new Set(restored?.bought ?? []));

  useEffect(() => {
    // Several cards can be expanded at once and each mounts a session. Only a session with real
    // progress may claim the storage slot — an idle shopping screen writing on mount would
    // silently overwrite another card's in-flight craft. (Two truly active sessions: last edit wins.)
    if (screen.kind === "shop" && attemptId == null && bought.size === 0) return;
    localStorage.setItem(LS_KEY, JSON.stringify({ recipeKey: r.key, domain: r.domain, screen, attemptId, bought: [...bought] } satisfies Saved));
  }, [r.key, r.domain, screen, attemptId, bought]);

  // inline: a finished/abandoned session resets to the shopping list
  const reset = (): void => {
    clearSavedSession();
    setAttemptId(null);
    setBought(new Set());
    setScreen({ kind: "shop" });
  };

  const toggleBought = (id: string): void =>
    setBought((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return { screen, setScreen, attemptId, bought, toggleBought, reset };
}

/** How it ended, logged with the player's own costs and sale. */
function OutcomeScreen(props: { brick: boolean; brickText: string; recipeKey: string; attemptId: number | null; onDone: () => void }) {
  return (
    <div className="space-y-4 p-4">
      <p className="text-lg font-medium text-neutral-100">{props.brick ? "Attempt bricked — log it honestly." : "Done — how did it end?"}</p>
      <p className="text-sm text-neutral-400">{props.brickText}</p>
      <AttemptForm recipeKey={props.recipeKey} attemptId={props.attemptId} onSaved={props.onDone} />
      <button onClick={props.onDone} className="text-xs text-neutral-400 underline hover:text-neutral-200">
        close without logging
      </button>
    </div>
  );
}

export function CraftSessionInline({ r, ex, icons }: { r: RecipeView; ex: number | null; icons: Record<string, string> }) {
  const s = useCraftSession(r);
  const matInfo: MatInfoFn = (id) => {
    const line = r.materials.find((m) => m.id === id);
    return { price: line?.unitDiv != null ? priceLabel(line.unitDiv, ex) : null, icon: icons[id] ?? null };
  };
  const inProgress = s.screen.kind !== "shop" || s.attemptId != null;

  return (
    <GuideRunner
      guide={r.guide}
      itemsAt={r.preview ? recipeStepItems(r.preview) : () => null}
      routeAt={(idx, total, misses) => stepRoute(r.preview ?? null, total, idx, misses)}
      liveIcon={r.heroIcon}
      screen={s.screen}
      go={s.setScreen}
      matInfo={matInfo}
      legality={(idx) => r.provenance.steps.find((l) => l.idx === idx) ?? null}
      onReset={inProgress ? s.reset : null}
      shop={<ShopScreen r={r} ex={ex} icons={icons} bought={s.bought} toggle={s.toggleBought} onStart={() => s.setScreen({ kind: "step", idx: 0, failed: false })} />}
      outcome={(brick) => <OutcomeScreen brick={brick} brickText={r.guide.brick} recipeKey={r.key} attemptId={s.attemptId} onDone={s.reset} />}
    />
  );
}
