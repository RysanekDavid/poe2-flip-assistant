"use client";

import { useEffect, useRef, type RefObject } from "react";
import { Search, TriangleAlert } from "lucide-react";
import { ItemArt } from "../../ui/ItemArt";

/** One rail entry, exchange or unique: what a click selects and what it will show. */
export interface RailEntry {
  slug: string;
  label: string;
  icon: string | null;
  /** A base type whose picture stands in until (or unless) `icon` arrives. */
  baseName?: string;
  /** Rows a click reveals under the active filters; null until the group's data is ready. */
  count: number | null;
}

export type RailSection = "exchange" | "uniques";

/** idle = not requested yet (no count), loading = "…", error = "—" plus a warning icon. */
export type RailStatus = "ready" | "loading" | "idle" | "error";

export interface RailGroup {
  section: RailSection;
  title: string;
  entries: readonly RailEntry[];
  /** Search matches in this group under its filters; null until the group's data is ready. */
  matches: number | null;
  status: RailStatus;
  /** Why the group has no data (shown on its header, loudly); set when status is "error". */
  error: string | null;
}

interface CategoryRailProps {
  /** A view above the groups that is not a category (the market overview): no count beside it. */
  top: { slug: string; label: string; icon: string | null };
  groups: readonly RailGroup[];
  /** Slug on screen; while searching only its section matters. */
  activeSlug: string;
  activeSection: RailSection;
  query: string;
  onSelect: (slug: string) => void;
  /** While searching, the other group's "All" row switches the results to that group. */
  onSearchSection: (section: RailSection) => void;
  onQuery: (query: string) => void;
}

const ROW =
  "flex shrink-0 items-center gap-2 rounded-md border px-2 py-1 lg:py-0.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 lg:w-full";
const ROW_ACTIVE = "border-amber-500/50 bg-amber-950/30 font-semibold text-neutral-100";
const ROW_IDLE = "border-line bg-surface/70 text-neutral-200 hover:border-neutral-600 hover:bg-neutral-800/70 hover:text-neutral-100";

/** `/` focuses the search from anywhere on the page, as on poe.ninja; typing in a field keeps its slash. */
function useSlashFocus(target: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (el instanceof HTMLElement && (el.isContentEditable || el.closest("input, textarea, select"))) return;
      e.preventDefault();
      target.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target]);
}

function SearchBox({ query, onQuery }: Pick<CategoryRailProps, "query" | "onQuery">) {
  const input = useRef<HTMLInputElement>(null);
  useSlashFocus(input);
  return (
    <label className="relative block">
      <span className="sr-only">Search all items and uniques</span>
      <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
      <input
        ref={input}
        type="search"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        placeholder="Search all items…"
        title="Press / to search — exchange items and uniques"
        className="h-9 w-full rounded-md border border-line bg-neutral-950 pl-8 pr-2 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-amber-400/60 focus:outline-none"
      />
    </label>
  );
}

/**
 * Below lg the rail is a horizontal strip, and a Uniques row (or its search row) sits far to the
 * right: scroll the strip so the current row is in view. Only the strip's own scrollLeft moves,
 * never the page, and only while it actually overflows (the lg column never does).
 */
function useStripFollowsActive(strip: RefObject<HTMLUListElement | null>, key: string) {
  useEffect(() => {
    const ul = strip.current;
    if (!ul || ul.scrollWidth <= ul.clientWidth) return;
    const row = ul.querySelector<HTMLElement>('[aria-current="true"]');
    if (!row) return;
    const left = row.getBoundingClientRect().left - ul.getBoundingClientRect().left + ul.scrollLeft;
    if (left < ul.scrollLeft || left + row.offsetWidth > ul.scrollLeft + ul.clientWidth) ul.scrollLeft = Math.max(0, left - 8);
  }, [strip, key]);
}

/** A count the group can vouch for: none before it was asked for, … while loading, — when it failed. */
function countText(n: number | null, status: RailStatus): string {
  if (status === "idle") return "";
  if (status === "error") return "—";
  return n === null ? "…" : String(n);
}

/** On lg the group title; below lg it shows only when the group failed, so the strip carries the warning too. */
function GroupHeader({ group }: { group: RailGroup }) {
  const visibility = group.error ? "flex shrink-0 self-center" : "hidden lg:flex";
  return (
    <li className={`${visibility} items-center gap-1.5 px-2 text-xs font-semibold uppercase tracking-wide text-neutral-500 lg:pt-2`}>
      {group.title}
      {group.error && (
        <span title={group.error} className="inline-flex">
          <TriangleAlert aria-hidden className="h-3.5 w-3.5 text-amber-300" />
          <span className="sr-only">
            {group.title} failed to load: {group.error}
          </span>
        </span>
      )}
    </li>
  );
}

function SearchRow({ group, current, onClick }: { group: RailGroup; current: boolean; onClick: () => void }) {
  const count = countText(group.matches, group.status);
  return (
    <li className="shrink-0">
      <button type="button" onClick={onClick} aria-current={current ? "true" : undefined} className={`${ROW} ${current ? ROW_ACTIVE : ROW_IDLE}`}>
        <Search aria-hidden className="h-5 w-5 text-neutral-400" />
        <span className="flex-1 whitespace-nowrap">All {group.section === "uniques" ? "uniques" : "exchange"}</span>
        {count !== "" && <span className="text-xs tabular-nums text-neutral-400">{count} {count === "1" ? "match" : "matches"}</span>}
      </button>
    </li>
  );
}

function EntryRow({ entry, status, current, onClick }: { entry: RailEntry; status: RailStatus; current: boolean; onClick: () => void }) {
  const count = countText(entry.count, status);
  return (
    <li className="shrink-0">
      <button type="button" onClick={onClick} aria-current={current ? "true" : undefined} className={`${ROW} ${current ? ROW_ACTIVE : ROW_IDLE}`}>
        <ItemArt src={entry.icon} baseName={entry.icon === null ? entry.baseName : null} size={6} />
        <span className="flex-1 whitespace-nowrap">{entry.label}</span>
        {count !== "" && <span className="text-xs tabular-nums text-neutral-500">{count}</span>}
      </button>
    </li>
  );
}

/**
 * poe.ninja's left rail in our tokens: an EXCHANGE and a UNIQUES group, each row with category art,
 * label and count, framed like a button; the active one in amber. Below lg it becomes one horizontal strip.
 */
export function CategoryRail({ top, groups, activeSlug, activeSection, query, onSelect, onSearchSection, onQuery }: CategoryRailProps) {
  const searching = query.trim() !== "";
  const strip = useRef<HTMLUListElement>(null);
  useStripFollowsActive(strip, `${activeSection}:${activeSlug}:${searching}`);
  return (
    <nav aria-label="Item categories" className="grid min-w-0 content-start gap-2 lg:sticky lg:top-[calc(var(--shell-h,0px)+1rem)] lg:max-h-[calc(100vh-var(--shell-h,0px)-2rem)] lg:overflow-y-auto lg:[scrollbar-width:thin]">
      <SearchBox query={query} onQuery={onQuery} />
      <ul ref={strip} className="flex gap-1 overflow-x-auto max-lg:[scrollbar-width:none] lg:grid lg:gap-0.5 lg:overflow-visible lg:pb-0">
        <EntryRow entry={{ ...top, count: null }} status="idle" current={!searching && activeSlug === top.slug} onClick={() => onSelect(top.slug)} />
        {groups.map((g) => (
          <RailGroupRows key={g.section} group={g} searching={searching} activeSlug={activeSlug} activeSection={activeSection} onSelect={onSelect} onSearchSection={onSearchSection} />
        ))}
      </ul>
    </nav>
  );
}

function RailGroupRows({ group, searching, activeSlug, activeSection, onSelect, onSearchSection }: { group: RailGroup; searching: boolean } & Pick<CategoryRailProps, "activeSlug" | "activeSection" | "onSelect" | "onSearchSection">) {
  return (
    <>
      <GroupHeader group={group} />
      {searching && <SearchRow group={group} current={group.section === activeSection} onClick={() => onSearchSection(group.section)} />}
      {group.entries.map((e) => (
        <EntryRow key={e.slug} entry={e} status={group.status} current={!searching && e.slug === activeSlug} onClick={() => onSelect(e.slug)} />
      ))}
    </>
  );
}
