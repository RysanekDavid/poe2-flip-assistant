import { useEffect, useMemo, useState } from "react";
import type { CraftGuide } from "../../core/craftRecipes";
import { flattenGuide } from "../../core/craftRetry";
import { parseStoredScreen, serializeScreen } from "./guideSession";
import type { Screen } from "./SessionStep";

/** Where a guide run with no attempt logging is kept, and the hook that owns its screen. */

/** The saved screen of `sessionKey` in `storageKey`; null when none fits (an unusable one is logged). */
export function readStored(storageKey: string, sessionKey: string, stepCount: number): Screen | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch (e: unknown) {
    console.error(`[guide-runner] could not read ${storageKey}`, e);
    return null;
  }
  const stored = parseStoredScreen(raw, sessionKey, stepCount);
  if (stored.ok) return stored.screen;
  console.error(`[guide-runner] ${storageKey}: ${stored.reason} — starting at the shopping list`);
  return null;
}

/** A failed write (storage full, private mode) costs only the resume — said loudly, never thrown mid-craft. */
function writeStored(storageKey: string, value: string | null): void {
  try {
    if (value == null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, value);
  } catch (e: unknown) {
    console.error(`[guide-runner] could not save ${storageKey} — a refresh will not resume this step`, e);
  }
}

/**
 * Screen state for a guide with no attempt logging, kept in `storageKey` under `sessionKey` so an
 * alt-tab to the game or a refresh resumes the same step. A different session key starts fresh; an
 * idle shopping screen never writes, so opening a guide can't overwrite another one's progress.
 */
export function useGuideScreen(storageKey: string, sessionKey: string, guide: CraftGuide): { screen: Screen; go: (s: Screen) => void; reset: () => void } {
  const stepCount = useMemo(() => flattenGuide(guide).length, [guide]);
  const [state, setState] = useState<{ key: string; screen: Screen }>({ key: sessionKey, screen: { kind: "shop" } });
  useEffect(() => {
    setState({ key: sessionKey, screen: readStored(storageKey, sessionKey, stepCount) ?? { kind: "shop" } });
  }, [storageKey, sessionKey, stepCount]);
  const screen = state.key === sessionKey ? state.screen : { kind: "shop" as const };
  const go = (next: Screen): void => {
    setState({ key: sessionKey, screen: next });
    writeStored(storageKey, serializeScreen(sessionKey, next));
  };
  const reset = (): void => {
    writeStored(storageKey, null);
    setState({ key: sessionKey, screen: { kind: "shop" } });
  };
  return { screen, go, reset };
}
