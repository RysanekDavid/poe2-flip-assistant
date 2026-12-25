"use client";

import { groupByTier, type TierListing } from "../../core/craftCostTier";
import { recipeCost } from "./cost/recipeCost";
import { TierHeader } from "./cost/TierMarks";
import type { CraftBudget } from "./cost/useCraftBudget";
import { useCraftQuotes } from "./CraftQuotesContext";
import type { RecipeView } from "./craftView";
import { RecipeRow, type DomainMeta } from "./RecipeRow";

interface Props {
  /** Already filtered and ranked: the order survives inside each tier and budget group. */
  recipes: readonly RecipeView[];
  budget: CraftBudget;
  ex: number | null;
  icons: Record<string, string>;
  intervalMin: number;
  domains: Readonly<Record<RecipeView["domain"], DomainMeta>>;
  open: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onOpen: (key: string) => void;
}

function HiddenNote({ hidden }: { hidden: TierListing<RecipeView>["hidden"] }) {
  const parts = [
    hidden.over > 0 ? `${hidden.over} above your budget` : null,
    hidden.unknown > 0 ? `${hidden.unknown} not fully priced` : null,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return <p role="status" className="text-center text-xs text-neutral-400">hidden: {parts.join(", ")}</p>;
}

/**
 * The recipes sectioned by the cost of one try, cheapest first. Headers and rows are siblings in one
 * container, so a row that changes tier on a price refresh moves without losing its open session.
 */
export function RecipeList({ recipes, budget, ex, icons, intervalMin, domains, open, onToggle, onOpen }: Props) {
  const { quotes } = useCraftQuotes();
  const ownBase = new Map(quotes.filter((q) => q.own.base).map((q) => [q.key, q.baseDiv]));
  const { groups, hidden } = groupByTier(recipes, (r) => recipeCost(r, ownBase.get(r.key) ?? null), {
    budgetDiv: budget.budgetDiv,
    onlyAffordable: budget.onlyAffordable && budget.budgetDiv != null,
    keep: (r) => open.has(r.key),
  });
  return (
    <div className="space-y-2">
      {groups.flatMap((group) => [
        <TierHeader key={`tier-${group.tier}`} tier={group.tier} count={group.rows.length} />,
        ...group.rows.map(({ item: r, cost, fit }) => (
          <RecipeRow
            key={r.key}
            r={r}
            cost={cost}
            fit={fit}
            budget={budget}
            ex={ex}
            icons={icons}
            meta={domains[r.domain]}
            intervalMin={intervalMin}
            open={open.has(r.key)}
            onToggle={() => onToggle(r.key)}
            onOpen={() => onOpen(r.key)}
          />
        )),
      ])}
      <HiddenNote hidden={hidden} />
    </div>
  );
}
