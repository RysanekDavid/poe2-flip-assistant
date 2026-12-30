"use client";

import { useEffect, useState } from "react";
import { KeyRound, Loader2, Check, ShieldCheck, ShieldAlert, ExternalLink, Lock } from "lucide-react";
import { LogoutEverywhere } from "./LogoutEverywhere";
import { Button } from "./ui/Button";
import { POESESSID_IS, POESESSID_STORED, POESESSID_USE } from "../lib/poesessidWording";
import { poeSettingsResponseSchema, type PoeSettingsResponse as PoeStatus } from "../lib/poeSettingsContract";

const hhmm = (iso: string | null): string =>
  iso == null ? "" : ` at ${new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;

/** Green only while the cookie works: a stored cookie trade2 rejected (403) is not "connected". */
function ConnectionBadge({ status }: { status: PoeStatus }) {
  if (status.connected && status.credStatus.state === "expired") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-950/40 px-2.5 py-1 text-xs text-amber-400" title={status.credStatus.error ?? undefined}>
        <ShieldAlert className="h-4 w-4" /> connected — cookie rejected (403){hhmm(status.credStatus.checkedAt)}
      </span>
    );
  }
  return status.connected ? (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-950/40 px-2.5 py-1 text-xs text-emerald-400">
      <ShieldCheck className="h-4 w-4" /> connected
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-950/40 px-2.5 py-1 text-xs text-amber-400">
      <ShieldAlert className="h-4 w-4" /> not connected
    </span>
  );
}

/**
 * Per-user trade2 connection. Each user pastes their OWN POESESSID (their pathofexile.com
 * session cookie), stored encrypted server-side. It runs that user's searches and stash reads; the
 * owner's also runs the poller's shared scans (lib/poesessidWording). The app never buys or whispers.
 */
export function SettingsPanel() {
  const [status, setStatus] = useState<PoeStatus | null>(null);
  const [poesessid, setPoesessid] = useState("");
  const [contact, setContact] = useState("");
  const [account, setAccount] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    fetch("/api/settings/poe")
      .then((r) => r.json())
      .then((body: unknown) => {
        const d = poeSettingsResponseSchema.parse(body);
        setStatus(d);
        setContact(d.contact ?? "");
        setAccount(d.account ?? "");
      })
      .catch((e: unknown) => setError(`failed to load settings: ${e instanceof Error ? e.message : String(e)}`));

  useEffect(() => {
    load();
  }, []);

  async function save(clear = false): Promise<void> {
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      const res = await fetch("/api/settings/poe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          poesessid: clear ? "" : poesessid.trim(),
          contact: contact.trim(),
          account: account.trim(),
          disconnect: clear,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "save failed");
      setStatus(poeSettingsResponseSchema.parse(d));
      setPoesessid("");
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-lg border border-neutral-800 bg-neutral-900/50 p-4">
      <header className="mb-3 flex flex-wrap items-center gap-2.5">
        <KeyRound className="h-5 w-5 text-sky-400" />
        <h2 className="text-lg font-semibold">Trade Connection</h2>
        {status && <ConnectionBadge status={status} />}
      </header>

      <p className="mb-4 max-w-2xl text-sm text-neutral-400">
        Paste your own <span className="font-mono text-neutral-300">POESESSID</span> cookie for live prices and your stash.{" "}
        <span className="text-neutral-300">{POESESSID_IS}</span> {POESESSID_STORED} {POESESSID_USE} Cookies expire; if searches start
        failing, paste a fresh one.
      </p>

      <div className="grid max-w-2xl gap-4">
        <label className="grid gap-1.5">
          <span className="text-sm font-medium text-neutral-400">
            POESESSID {status?.connected && <span className="text-neutral-400">— a value is saved; leave blank to keep it</span>}
          </span>
          <input
            type="password"
            value={poesessid}
            onChange={(e) => setPoesessid(e.target.value)}
            placeholder={status?.connected ? "•••••••• (saved)" : "32-char hex from your browser cookies"}
            autoComplete="off"
            className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 font-mono text-neutral-200 outline-none focus:border-sky-500"
          />
        </label>

        {/* short placeholders: the column is half the page wide, the "why" sits under each label */}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <span className="text-sm font-medium text-neutral-300">Contact email (optional)</span>
            <input
              type="email"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="you@example.com"
              className="min-w-0 rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-200 outline-none focus:border-sky-500"
            />
            <span className="text-xs text-neutral-400">identifies this tool to GGG</span>
          </label>
          <label className="grid gap-1.5">
            <span className="text-sm font-medium text-neutral-300">Account name</span>
            <input
              type="text"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="Name#1234"
              className="min-w-0 rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-200 outline-none focus:border-sky-500"
            />
            <span className="text-xs text-neutral-400">needed only for the Stash page</span>
          </label>
        </div>

        {error && <p role="alert" className="text-sm text-bad">{error}</p>}

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="primary" onClick={() => void save(false)} disabled={saving}>
            {saving ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : saved ? <Check aria-hidden className="h-4 w-4" /> : null}
            {saved ? "Saved" : "Save"}
          </Button>
          {status?.connected && (
            <Button variant="danger" onClick={() => void save(true)} disabled={saving}>
              Disconnect
            </Button>
          )}
        </div>
      </div>

      <details className="mt-5 max-w-2xl text-sm text-neutral-500">
        <summary className="cursor-pointer text-neutral-400 hover:text-neutral-200">How do I find my POESESSID?</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>
            Log in at{" "}
            <a
              href="https://www.pathofexile.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-sky-400 hover:text-sky-300"
            >
              pathofexile.com <ExternalLink className="h-3 w-3" />
            </a>
            .
          </li>
          <li>Open dev tools (F12) → Application → Cookies → pathofexile.com.</li>
          <li>
            Copy the value of <span className="font-mono text-neutral-300">POESESSID</span> and paste it above.
          </li>
        </ol>
        <p className="mt-2 text-xs text-neutral-400">
          Do not send it to anyone or paste it anywhere else. Logging out of the site invalidates it.
        </p>
      </details>
      <ChangePassword />
      <LogoutEverywhere />
    </section>
  );
}

/**
 * Beginner-mode account block: password and sessions only. The POESESSID trade connection above
 * belongs to features beginner mode hides, so it is not offered until the user switches to Advanced.
 */
export function AccountSecurityPanel() {
  return (
    <section className="rounded-lg border border-neutral-800 bg-neutral-900/50 p-4 [&>div:first-child]:mt-0 [&>div:first-child]:border-t-0 [&>div:first-child]:pt-0">
      <ChangePassword />
      <LogoutEverywhere />
    </section>
  );
}

/** Change the logged-in user's password (verifies the current one server-side). */
function ChangePassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(): Promise<void> {
    setError(null);
    setDone(false);
    if (next.length < 8) return setError("new password must be at least 8 characters");
    if (next !== confirm) return setError("new passwords don't match");
    setSaving(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current, next }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? "change failed");
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone(true);
      window.setTimeout(() => setDone(false), 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-8 max-w-2xl border-t border-neutral-800 pt-6">
      <header className="mb-3 flex items-center gap-2.5">
        <Lock className="h-4 w-4 text-neutral-400" />
        <h3 className="text-base font-semibold">Change password</h3>
      </header>
      <div className="grid gap-4">
        <label className="grid gap-1.5">
          <span className="text-sm font-medium text-neutral-400">Current password</span>
          <input
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-200 outline-none focus:border-sky-500"
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5">
            <span className="text-sm font-medium text-neutral-400">New password (min 8)</span>
            <input
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-200 outline-none focus:border-sky-500"
            />
          </label>
          <label className="grid gap-1.5">
            <span className="text-sm font-medium text-neutral-400">Confirm new password</span>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              className="rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-200 outline-none focus:border-sky-500"
            />
          </label>
        </div>
        {error && <p className="text-sm text-bad">{error}</p>}
        <div>
          <Button onClick={() => void submit()} disabled={saving || !current || !next}>
            {saving ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : done ? <Check aria-hidden className="h-4 w-4" /> : null}
            {done ? "Changed" : "Change password"}
          </Button>
        </div>
      </div>
    </div>
  );
}
