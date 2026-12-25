"use client";

import { useId, useState } from "react";
import { intentMoves, modLines, type Intent, type IntentOption, type IntentResult, type ModLine, type OptionGroup } from "../../../core/tools/craftmoves/intent";
import { rankOptions, TOP_PER_GROUP, type RankedOption } from "../../../core/tools/craftmoves/intentRank";
import type { BlockedMoveView, CraftMovesResponse } from "../../../lib/tools/craftMovesContract";
import { costLabel, FitTag, missingText } from "../cost/CostViews";
import type { CraftBudget } from "../cost/useCraftBudget";
import { MatIcon } from "../craftView";
import { UnverifiedBadge } from "./MovesTable";
import { MoveWarnings } from "./MoveWarnings";

function groupTitle(group: OptionGroup, intent: Intent): string {
  switch (group) {
    case "add":
      return `Can add to this side${intent.kind === "fill" ? ` (${intent.side})` : ""}`;
    case "frees":
      return "Frees this slot";
    case "replace":
      return "Can change this mod";
    case "reroll":
      return "Rerolls, keeps the mod";
    case "rebuild":
      return "Rebuilds the whole item";
  }
}

const RISK_WORD: Record<OptionGroup, string> = {
  add: "also at risk",
  frees: "at random, also at risk",
  replace: "also at risk",
  reroll: "also rerolls",
  rebuild: "also lost",
};

function AtRisk({ option, kept }: { option: IntentOption; kept: ReadonlySet<string> }) {
  if (option.group === "add" || (option.group === "reroll" && option.atRisk.length === 0)) return null;
  if (option.atRisk.length === 0) return <p className="text-xs text-neutral-300">only this mod can be hit</p>;
  return (
    <p className="text-xs text-neutral-400">
      {RISK_WORD[option.group]}:{" "}
      {option.atRisk.map((l: ModLine, i) => (
        <span key={l.key}>
          {i > 0 && " · "}
          <span className={kept.has(l.key) ? "font-semibold text-red-300" : "text-neutral-300"}>
            {l.text}
            {kept.has(l.key) ? " (you keep this)" : ""}
          </span>
        </span>
      ))}
    </p>
  );
}

interface RowProps {
  option: RankedOption;
  kept: ReadonlySet<string>;
  budget: CraftBudget;
  ex: number | null;
}

function OptionRow({ option, kept, budget, ex }: RowProps) {
  const { move: m, cost, fit } = option;
  return (
    <li className="space-y-0.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex shrink-0 -space-x-1">
          {m.materials.map((x) => (
            <span key={x.key} title={x.label}>
              <MatIcon icon={x.icon} size={5} />
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1 basis-40 text-sm text-neutral-100" title={[`effect: ${m.effect}`, ...m.notes].join("\n")}>
          {m.label}
        </span>
        {!m.verified && <UnverifiedBadge source={m.source} />}
        <span className="text-sm tabular-nums text-neutral-200" title={missingText(cost) || "materials at today's prices"}>
          {costLabel(cost, cost.knownDiv, ex)}
        </span>
        <FitTag fit={fit} budget={budget} showFits={cost.knownDiv != null} />
      </div>
      {option.note && <p className="text-xs text-neutral-400">{option.note}</p>}
      <AtRisk option={option} kept={kept} />
      <MoveWarnings warnings={m.warnings} />
    </li>
  );
}

interface GroupProps {
  title: string;
  options: RankedOption[];
  kept: ReadonlySet<string>;
  budget: CraftBudget;
  ex: number | null;
}

/** One kind of answer: the best few rows, the rest behind "show N more". */
function OptionSection({ title, options, kept, budget, ex }: GroupProps) {
  const [all, setAll] = useState(false);
  const listId = useId();
  const extra = options.length - TOP_PER_GROUP;
  return (
    <section>
      <h5 className="text-xs uppercase tracking-wider text-neutral-400">{title}</h5>
      <ul id={listId} className="divide-y divide-neutral-800">
        {(all ? options : options.slice(0, TOP_PER_GROUP)).map((o) => (
          <OptionRow key={o.move.id} option={o} kept={kept} budget={budget} ex={ex} />
        ))}
      </ul>
      {extra > 0 && (
        <button
          type="button"
          aria-expanded={all}
          aria-controls={listId}
          onClick={() => setAll(!all)}
          className="rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-200 hover:border-neutral-500"
        >
          {all ? "show fewer" : `show ${extra} more`}
        </button>
      )}
    </section>
  );
}

/** Refused rules that would have served, one line per distinct reason. */
function Refused({ blocked, open }: { blocked: BlockedMoveView[]; open: boolean }) {
  if (blocked.length === 0) return null;
  const byReason = new Map<string, string[]>();
  for (const b of blocked) byReason.set(b.reason, [...(byReason.get(b.reason) ?? []), b.label]);
  return (
    <details open={open} className="text-xs text-neutral-400">
      <summary className="cursor-pointer select-none">{blocked.length} refused — why</summary>
      <ul className="mt-1 space-y-1">
        {[...byReason].map(([reason, labels]) => (
          <li key={reason}>
            <span className="text-neutral-300">{labels.join(", ")}</span>: {reason}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** What to say before anything is tapped, including why nothing can be. */
export function intentHint(r: CraftMovesResponse): string {
  const { state } = r;
  if (r.locked) return `Nothing to change: ${r.locked}.`;
  if (state.rarity === "Normal") return "A normal item has no mods or affix slots to tap yet — the moves below turn it magic or rare.";
  const slotsUnknown = state.openPrefixes == null && state.openSuffixes == null;
  if (slotsUnknown) return "Tap a mod to change or keep it. Open slots are unknown here (see the notes under the item), so none is offered to fill.";
  return "Tap a mod to change or keep it, or an open slot to fill it.";
}

function statusText(result: IntentResult, intent: Intent): string {
  const n = result.options.length;
  if (n > 0) return `${n} legal move${n === 1 ? "" : "s"} · no odds: PoE2 mod weights are not public`;
  const nothing = `No legal move ${intent.kind === "fill" ? `adds a ${intent.side} to this item` : "can change this mod"}`;
  return result.blocked.length === 0 ? `${nothing}: no rule in the verified list does it for this item.` : `${nothing}:`;
}

interface Props {
  r: CraftMovesResponse;
  intent: Intent | null;
  kept: ReadonlySet<string>;
  budget: CraftBudget;
}

/**
 * The legal moves that serve the tapped mod or slot, grouped by what they do to it. Always mounted:
 * its status line is a live region, which only announces changes to an element already there.
 */
export function IntentMoves({ r, intent, kept, budget }: Props) {
  const result = intent && intentMoves({ state: r.state, moves: r.moves, blocked: r.blocked, intent, kept });
  const options = rankOptions(result?.options ?? [], budget.budgetDiv);
  const target = intent?.kind === "change" ? modLines(r.state).find((l) => l.key === intent.key) : null;
  const heading = !intent ? null : intent.kind === "fill" ? `Fill the open ${intent.side}` : `Change: ${target?.text ?? "this mod"}`;
  const groups = [...new Set(options.map((o) => o.group))];
  return (
    <div className="space-y-2">
      {heading && <h4 className="text-sm font-semibold text-neutral-100">{heading}</h4>}
      <p role="status" className={intent ? "text-xs text-neutral-400" : "text-sm text-neutral-400"}>
        {result && intent ? statusText(result, intent) : intentHint(r)}
      </p>
      {intent &&
        groups.map((group) => (
          // keyed by the question too, so "show more" closes again on the next tap
          <OptionSection
            key={`${intent.kind}-${intent.kind === "fill" ? intent.side : intent.key}-${group}`}
            title={groupTitle(group, intent)}
            options={options.filter((o) => o.group === group)}
            kept={kept}
            budget={budget}
            ex={r.rates.exaltPerDivine}
          />
        ))}
      {result && <Refused blocked={result.blocked} open={options.length === 0} />}
    </div>
  );
}
