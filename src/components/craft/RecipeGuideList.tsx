"use client";

import { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import type { CraftDomain } from "../../core/craftRecipes";
import { useNavMode } from "../shell/NavModeProvider";
import { Panel } from "../ui/Panel";
import { clearSavedSession, loadSavedSession } from "./CraftSessionWizard";
import { HotClassPicker, useHotClass } from "./HotClassPicker";
import { RecipeGuideRow } from "./RecipeGuideRow";
import { useRecipeGuides } from "./RecipeGuidesContext";
import { WithdrawnSessionNotice } from "./WithdrawnSessionNotice";
import { DOMAIN_ORDER, DOMAIN_TITLE, recipeSections } from "./recipeOrder";

type TypeFilter = "all" | CraftDomain;

const FILTERS: readonly TypeFilter[] = ["all", ...DOMAIN_ORDER];

function FilterChips({ filter, onFilter }: { filter: TypeFilter; onFilter: (f: TypeFilter) => void }) {
  return (
    <div role="group" aria-label="Filter recipes" className="flex flex-wrap gap-1.5">
      {FILTERS.map((f) => (
        <button
          key={f}
          type="button"
          aria-pressed={f === filter}
          onClick={() => onFilter(f)}
          className={`h-8 rounded-md border px-3 text-sm ${
            f === filter ? "border-amber-400/50 bg-amber-400/10 text-amber-100" : "border-line text-neutral-400 hover:border-neutral-600 hover:text-neutral-100"
          }`}
        >
          {f === "all" ? "All" : DOMAIN_TITLE[f]}
        </button>
      ))}
    </div>
  );
}

/** Expanded-card set; a craft session in progress re-expands its card after a refresh/alt-tab. */
function useOpenCards() {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [session, setSession] = useState<ReturnType<typeof loadSavedSession>>(null);
  useEffect(() => {
    const saved = loadSavedSession();
    setSession(saved);
    if (saved) setOpen((prev) => new Set(prev).add(saved.recipeKey));
  }, []);
  const dropSession = (): void => {
    clearSavedSession();
    setSession(null);
  };
  const toggle = (key: string): void =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return { open, toggle, session, dropSession };
}

/** The recipe checks predate the current game data; the operator step lives in the owner's tooltip only. */
function StaleAuditNotice({ patch }: { patch: string }) {
  const { me } = useNavMode();
  const ownerHint = me.role === "owner" ? "Owner: run npm run craft:audit-recipes and commit recipe-audit.json." : undefined;
  return (
    <p role="alert" title={ownerHint} className="mb-3 rounded-md border border-amber-400/40 bg-amber-950/20 px-3 py-2 text-sm text-amber-300">
      Our game data changed since these recipes were last checked (patch {patch}), so their &ldquo;checked on&rdquo; badges may be out of date.
      Read a recipe&apos;s steps against your game before you spend on it.
    </p>
  );
}

/** Every listed recipe as a guide: hot items first, then by item type. */
export function RecipeGuideList() {
  const { data, error } = useRecipeGuides();
  const [filter, setFilter] = useState<TypeFilter>("all");
  const cards = useOpenCards();
  const [pickedClass, pickClass] = useHotClass(data?.hot ?? null);
  // an open card holds the player's craft session: no filter may hide it
  const shown = (data?.recipes ?? []).filter(
    (r) => cards.open.has(r.key) || ((filter === "all" || r.domain === filter) && (pickedClass === null || r.hotFor.includes(pickedClass))),
  );
  const withdrawn = data?.withdrawn.find((r) => r.key === cards.session?.recipeKey);
  return (
    <Panel>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterChips filter={filter} onFilter={setFilter} />
        {data && <HotClassPicker info={data.hot} picked={pickedClass} onPick={pickClass} />}
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-bad">error: {error}</p>}
      {data && !data.audit.current && <StaleAuditNotice patch={data.audit.gameDataPatch} />}
      {withdrawn && <WithdrawnSessionNotice label={withdrawn.label} logged={cards.session?.attemptId != null} onDismiss={cards.dropSession} />}
      {recipeSections(shown).map((section) => (
        <section key={section.id} className="mb-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-neutral-300">
            {section.id === "hot" && <Flame aria-hidden className="h-4 w-4 text-orange-300" />}
            {section.title}
            <span className="text-xs font-normal normal-case text-neutral-400">{section.recipes.length}</span>
          </h3>
          <ul className="space-y-2">
            {section.recipes.map((r) => (
              <RecipeGuideRow
                key={r.key}
                r={r}
                ex={data?.exaltPerDivine ?? null}
                icons={data?.icons ?? {}}
                pickedClass={pickedClass}
                open={cards.open.has(r.key)}
                onToggle={cards.toggle}
              />
            ))}
          </ul>
        </section>
      ))}
      {shown.length === 0 && !error && <p className="py-3 text-center text-sm text-neutral-400">{data ? "No recipe matches this filter." : "Loading recipes…"}</p>}
    </Panel>
  );
}
