import { z } from "zod/v3";
import { NOTIFY_TYPES, type NotifyType } from "../core/notify/prefs";
import { SnipeCardSchema } from "./snipeCard";

/** /api/alerts payload. Parsed at the client boundary so a server shape change fails loudly. */
export const AlertSchema = z.object({
  id: z.number(),
  type: z.string(),
  item_id: z.string(),
  item_name: z.string().nullable(),
  message: z.string(),
  value: z.number().nullable(),
  threshold: z.number().nullable(),
  whisper: z.string().nullable(),
  link: z.string().nullable(),
  details: SnipeCardSchema.nullable(), // SNIPE item card
  details_error: z.string().nullable(), // a stored card that no longer parses
  seen: z.number(),
  created_at: z.string(),
  foreign_league: z.string().nullable(), // set when the alert belongs to a league other than the one viewed
});
export type Alert = z.infer<typeof AlertSchema>;

export const AlertTypeCountSchema = z.object({ type: z.string(), total: z.number(), unseen: z.number() });
export type AlertTypeCount = z.infer<typeof AlertTypeCountSchema>;

export const AlertCenterSchema = z.object({
  alerts: z.array(AlertSchema),
  counts: z.array(AlertTypeCountSchema),
  tickerMuted: z.array(z.string()),
  soundTypes: z.array(z.string()), // types that chime on arrival
  popupTypes: z.array(z.string()), // types that raise a desktop (browser) popup
});
export type AlertCenterData = z.infer<typeof AlertCenterSchema>;

export interface AlertGroup {
  type: string;
  total: number;
  unseen: number;
  muted: boolean;
  alerts: Alert[]; // newest first; capped server-side per type
}

/** Actionable types first; unknown/legacy types after, alphabetically. */
function priority(type: string): number {
  const i = (NOTIFY_TYPES as readonly string[]).indexOf(type);
  return i === -1 ? NOTIFY_TYPES.length : i;
}

function byNewest(a: Alert, b: Alert): number {
  return b.created_at.localeCompare(a.created_at) || b.id - a.id;
}

/**
 * One group per alert type. Counts come from the server's exact per-type totals (the row list
 * is capped per type); a type present only in rows falls back to counting those rows.
 * Unmuted groups come first, then by priority, then by name.
 */
export function groupAlerts(alerts: readonly Alert[], counts: readonly AlertTypeCount[], muted: readonly string[]): AlertGroup[] {
  const mutedSet = new Set(muted);
  const groups = new Map<string, AlertGroup>();
  for (const c of counts) {
    groups.set(c.type, { type: c.type, total: c.total, unseen: c.unseen, muted: mutedSet.has(c.type), alerts: [] });
  }
  for (const a of alerts) {
    let g = groups.get(a.type);
    if (!g) {
      g = { type: a.type, total: 0, unseen: 0, muted: mutedSet.has(a.type), alerts: [] };
      groups.set(a.type, g);
    }
    g.alerts.push(a);
  }
  for (const g of groups.values()) {
    g.alerts.sort(byNewest);
    if (!counts.some((c) => c.type === g.type)) {
      g.total = g.alerts.length;
      g.unseen = g.alerts.filter((a) => a.seen === 0).length;
    }
  }
  return [...groups.values()]
    .filter((g) => g.total > 0)
    .sort((a, b) => Number(a.muted) - Number(b.muted) || priority(a.type) - priority(b.type) || a.type.localeCompare(b.type));
}

/** Badge number: unseen alerts the user has not muted. */
export function unmutedUnseen(groups: readonly AlertGroup[]): number {
  return groups.reduce((n, g) => n + (g.muted ? 0 : g.unseen), 0);
}

/**
 * Types that ask you to act now (buy the snipe, run the craft, place the flip). LEAGUE / PATCH /
 * TREND / SPIKE are information: they stay in the feed but must not light up the bell — a league
 * switch already has its own banner, and a patch has its own tab plus Discord; the bell stays a
 * count of money you can make right now.
 */
export const ACTIONABLE_ALERT_TYPES: readonly NotifyType[] = ["SNIPE", "CRAFT_MARGIN", "SPREAD"];

/** Bell badge: unseen, unmuted alerts of actionable types only. */
export function actionableUnseen(groups: readonly AlertGroup[]): number {
  const actionable = new Set<string>(ACTIONABLE_ALERT_TYPES);
  return groups.reduce((n, g) => n + (!g.muted && actionable.has(g.type) ? g.unseen : 0), 0);
}

/** The ticker's inline strip: newest `n` alerts of unmuted types. */
export function tickerRecent(alerts: readonly Alert[], muted: readonly string[], n = 3): Alert[] {
  const mutedSet = new Set(muted);
  return alerts.filter((a) => !mutedSet.has(a.type)).sort(byNewest).slice(0, n);
}

/** Alerts newer than the last one the browser reacted to whose type has `channel` on, newest first. */
export function freshForNotify(alerts: readonly Alert[], lastNotifiedId: number, types: readonly string[]): Alert[] {
  const on = new Set(types);
  return alerts.filter((a) => a.id > lastNotifiedId && on.has(a.type)).sort((a, b) => b.id - a.id);
}

/** Highest id in the feed — the browser-notify baseline, muted or not, so unmuting never replays history. */
export function maxAlertId(alerts: readonly Alert[]): number {
  return alerts.reduce((m, a) => Math.max(m, a.id), 0);
}

/** Consecutive repeats of one type + item, folded into a single feed row. */
export interface AlertRun {
  alert: Alert; // the newest of the run — its message carries the latest value
  count: number;
  unseen: boolean; // any alert in the run still unseen
}

// item_name is part of the key: LEAGUE rows share item_id "league" but name different leagues.
const runKey = (a: Alert): string => `${a.type}\u0000${a.item_id}\u0000${a.item_name ?? ""}`;

/**
 * Fold ADJACENT alerts of the same type + item (input newest first) into one row with a ×N count.
 * Only adjacent ones: an interleaved alert for something else keeps the timeline honest. SNIPE
 * never folds — each is its own listing and card. Pure.
 */
export function collapseRuns(alerts: readonly Alert[]): AlertRun[] {
  const runs: AlertRun[] = [];
  let lastKey: string | null = null;
  for (const a of alerts) {
    const key = a.type === "SNIPE" ? null : runKey(a);
    const run = runs[runs.length - 1];
    if (run && key !== null && key === lastKey) {
      run.count += 1;
      run.unseen ||= a.seen === 0;
    } else {
      runs.push({ alert: a, count: 1, unseen: a.seen === 0 });
    }
    lastKey = key;
  }
  return runs;
}
