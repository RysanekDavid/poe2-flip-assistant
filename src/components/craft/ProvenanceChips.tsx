"use client";

import type { LegalityCheck, LegalityVerdict, ProvenanceView, StaleReason, StepLegality } from "../../core/craftProvenance/schema";
import { Tooltip } from "../ui/Tooltip";

// Same chip anatomy as ClaimBadge: neutral when settled, amber only when the player should check.
const CHIP = "inline-flex cursor-help items-center rounded border px-1.5 text-xs font-normal";
const SETTLED = `${CHIP} border-line text-neutral-400`;
const UNSETTLED = `${CHIP} border-amber-400/40 text-amber-300`;

export function staleText(reason: StaleReason): string {
  if (reason.kind === "patch") return `${reason.version} patch notes name ${reason.items.join(", ")}`;
  if (reason.kind === "game-data") return `not re-checked since the ${reason.version} game data`;
  return `game data changed for ${reason.entities.join(", ")}`;
}

const STATUS_MEANING = {
  reviewed: "Checked step by step against our crafting rules and the game data on this patch.",
  draft: "Not fully checked: a source could not be found, or a step is still marked unverified.",
  stale: "The game changed something this recipe uses after it was checked. Read the steps against your game before you spend.",
} as const satisfies Record<ProvenanceView["status"], string>;

const STATUS_LABEL = {
  reviewed: "checked on",
  draft: "partly checked on",
  stale: "last checked on",
} as const satisfies Record<ProvenanceView["status"], string>;

/** One chip for status + patch: "checked on 0.5.5b", "partly checked on 0.5.5b", or an amber "last checked on 0.5.5b". */
export function StatusChip({ p }: { p: Pick<ProvenanceView, "status" | "patchVerified" | "stale"> }) {
  const label = `${STATUS_LABEL[p.status]} ${p.patchVerified}`;
  const tip = (
    <span className="block space-y-1">
      <span className="block">{STATUS_MEANING[p.status]}</span>
      {p.stale.map((r) => (
        <span key={staleText(r)} className="block text-amber-200">
          {staleText(r)}
        </span>
      ))}
    </span>
  );
  return (
    <Tooltip tip={tip}>
      <span className={p.status === "stale" ? UNSETTLED : SETTLED}>{label}</span>
    </Tooltip>
  );
}

const LEGALITY_LABEL: Record<LegalityVerdict, string> = { ok: "rules check out", unknown: "partly unchecked", violation: "breaks a rule" };

function CheckLine({ c }: { c: LegalityCheck }) {
  const mark = c.verdict === "ok" ? "✓" : c.verdict === "violation" ? "✗" : "?";
  return (
    <span className={`block ${c.verdict === "violation" ? "text-amber-200" : c.verdict === "unknown" ? "text-neutral-400" : ""}`}>
      {mark} {c.detail} <span className="text-neutral-500">({c.source})</span>
    </span>
  );
}

/** Per-step legality: floors, ilvl gates, omen pairing and catalog presence, details on hover. */
export function LegalityChip({ step }: { step: StepLegality }) {
  const tip = (
    <span className="block space-y-0.5">
      {step.checks.map((c, i) => (
        <CheckLine key={`${c.kind}-${i}`} c={c} />
      ))}
    </span>
  );
  return (
    <Tooltip tip={tip}>
      <span className={step.verdict === "violation" ? UNSETTLED : SETTLED}>{LEGALITY_LABEL[step.verdict]}</span>
    </Tooltip>
  );
}
