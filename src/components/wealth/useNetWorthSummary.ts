"use client";

import { useSyncExternalStore } from "react";
import { netWorthSummarySchema, type NetWorthSummary } from "../../lib/balanceSummaryContract";
import { assertOk, describeError } from "../../lib/clientWarn";

export interface NetWorthState {
  data: NetWorthSummary | null;
  /** Why the last read failed; the previous data, if any, is kept beside it. */
  error: string | null;
  loaded: boolean;
}

const ROUTE = "/api/balance/summary";
const POLL_MS = 120_000;
const INITIAL: NetWorthState = { data: null, error: null, loaded: false };

/*
 * One poll for every reader (the header's net-worth chip and Home's stash card): a module-level
 * store that runs while anyone is subscribed, so a second reader never adds a second request.
 */
let state: NetWorthState = INITIAL;
let timer: number | null = null;
/** Bumped on every reset, so a read that started for the previous account is thrown away. */
let session = 0;
const listeners = new Set<() => void>();

function emit(next: NetWorthState): void {
  state = next;
  for (const listener of listeners) listener();
}

/**
 * Forget the net worth on logout and login: this store outlives a client-side navigation, so the
 * next account would otherwise see the previous one's number.
 */
export function resetNetWorthSummary(): void {
  session += 1;
  emit(INITIAL);
}

/** The store itself, for useSyncExternalStore and its test. */
export const netWorthSnapshot = (): NetWorthState => state;

function load(): void {
  const startedIn = session;
  fetch(ROUTE, { cache: "no-store" })
    .then(async (r) => netWorthSummarySchema.parse(await assertOk(r, ROUTE).json()))
    .then((data) => {
      if (startedIn === session) emit({ data, error: null, loaded: true });
    })
    .catch((e: unknown) => {
      console.warn("[net-worth] summary read failed:", describeError(e));
      if (startedIn === session) emit({ data: state.data, error: describeError(e), loaded: true });
    });
}

export function subscribeNetWorth(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    load();
    timer = window.setInterval(load, POLL_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      window.clearInterval(timer);
      timer = null;
    }
  };
}

/** The latest net-worth summary, shared by every component that shows it. */
export function useNetWorthSummary(): NetWorthState {
  return useSyncExternalStore(subscribeNetWorth, netWorthSnapshot, () => INITIAL);
}
