"use client";

import { useEffect, useState } from "react";
import { craftPlansFailureSchema, craftPlansResponseSchema, servedPlanSchema, type CraftPlansResponse, type ServedPlan } from "../../../lib/craftPlanContract";
import { withBlockedNames } from "./blockedNames";

interface State<T> {
  data: T | null;
  error: string | null;
  /** False only where the server said it has no plan folder. */
  configured: boolean;
}

export interface Loaded<T> extends State<T> {
  retry: () => void;
}

class LoadError extends Error {
  constructor(
    message: string,
    readonly configured: boolean,
  ) {
    super(message);
  }
}

/** A failure that says nothing about the folder is taken as a configured server's, so that it shows. */
async function configuredAfter(response: Response): Promise<boolean> {
  try {
    return craftPlansFailureSchema.parse(await response.json()).configured;
  } catch (e: unknown) {
    console.warn("[craft] the failure carried no detail", e);
    return true;
  }
}

async function get(url: string): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) throw new LoadError(`the server answered ${response.status}`, await configuredAfter(response));
  return response.json() as Promise<unknown>;
}

const named = (plan: ServedPlan): ServedPlan => ({ ...plan, document: withBlockedNames(plan.document) });
const loadList = async (): Promise<CraftPlansResponse> => {
  const list = craftPlansResponseSchema.parse(await get("/api/craft/plans"));
  return { ...list, plans: list.plans.map(named) };
};
const loadPlan = async (file: string): Promise<ServedPlan> => named(servedPlanSchema.parse(await get(`/api/craft/plans?plan=${encodeURIComponent(file)}`)));

const PENDING = { data: null, error: null, configured: true };

/** Loads once per key and try; an answer for one no longer wanted is dropped. */
function useLoaded<T>(key: string, load: () => Promise<T>): Loaded<T> {
  const [attempt, setAttempt] = useState(0);
  const asked = `${key}#${attempt}`;
  const [state, setState] = useState<State<T> & { asked: string }>({ asked, ...PENDING });
  useEffect(() => {
    let wanted = true;
    load()
      .then((data) => wanted && setState({ asked, data, error: null, configured: true }))
      .catch((e: unknown) => {
        console.error("[craft] plans", e);
        const configured = e instanceof LoadError ? e.configured : true;
        if (wanted) setState({ asked, data: null, error: e instanceof Error ? e.message : String(e), configured });
      });
    return () => {
      wanted = false;
    };
    // the loader is made anew on every render, and the key says when it asks for something else
  }, [asked]);
  const retry = (): void => setAttempt((n) => n + 1);
  return { ...(state.asked === asked ? state : PENDING), retry };
}

/** Fetched once: a plan file changes only when someone writes a new one. */
export const usePlans = (): Loaded<CraftPlansResponse> => useLoaded("list", loadList);
export const usePlanDetail = (file: string): Loaded<ServedPlan> => useLoaded(file, () => loadPlan(file));
