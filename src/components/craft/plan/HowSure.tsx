import type { ServedPlan } from "../../../lib/craftPlanContract";
import { Panel } from "../../ui/Panel";
import { ageText, planAge } from "./ageModel";
import { lastBases } from "./figures";
import { money, percent, signedMoney } from "./money";
import { OddsNote } from "./OddsNote";
import { readable } from "./plainNames";
import { priceSource } from "./priceSource";
import { caveatsOf, closeCallLines } from "./remarksModel";

/** Everything the numbers rest on, folded: sale prices, price age, assumptions and what is left out. */

function Heading({ children }: { children: React.ReactNode }) {
  return <h4 className="mb-1 text-sm font-semibold text-neutral-200">{children}</h4>;
}

function List({ title, lines }: { title: string; lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <div>
      <Heading>{title}</Heading>
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-neutral-400">
        {lines.map((l, i) => (
          <li key={i} className="break-words">{readable(l)}</li>
        ))}
      </ul>
    </div>
  );
}

function Notes({ lines }: { lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <details>
      <summary className="cursor-pointer text-sm font-semibold text-neutral-200">Notes from the plan ({lines.length})</summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-neutral-400">
        {lines.map((l, i) => (
          <li key={i} className="break-words">{readable(l)}</li>
        ))}
      </ul>
    </details>
  );
}

function SaleShares({ plan }: { plan: ServedPlan }) {
  const { saleShares } = plan.document;
  const ex = plan.exaltPerDivine;
  if (saleShares.length === 0) return null;
  return (
    <div>
      <Heading>If items sell for less than asked</Heading>
      <ul className="space-y-1 text-sm">
        {saleShares.map((s) => (
          <li key={s.share} className={`flex flex-wrap items-baseline gap-x-3 rounded-md border px-2.5 py-1 ${s.current ? "border-amber-400/60" : "border-line"}`}>
            <span className="w-28 text-neutral-200">
              at {percent(s.share)} of ask{s.current && <span className="text-xs text-amber-200"> (used)</span>}
            </span>
            <span className={`whitespace-nowrap tabular-nums sm:w-28 ${s.pays ? "text-emerald-300" : "text-red-300"}`}>{signedMoney(s.net, ex)} a base</span>
            <span className="min-w-0 basis-full text-neutral-400 sm:flex-1 sm:basis-0">
              {s.pays ? "" : "does not pay · "}
              {s.startLabel}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function priceLines(plan: ServedPlan, nowMs: number): string[] {
  const doc = plan.document;
  const age = planAge(doc, nowMs, plan.leagueStartMs);
  const all = [...doc.prices.materials, ...doc.prices.sales];
  const named = (status: "assumed" | "unknown"): string => all.filter((p) => p.status === status).map((p) => p.label).join(", ");
  return [
    ...age.groups.map((g) => `${g.label}: the oldest is ${ageText(g.ageMs)} old; up to ${ageText(g.limitMs)} counts as current.`),
    ...(named("assumed") ? [`Assumed, not measured: ${named("assumed")}.`] : []),
    ...(named("unknown") ? [`No price: ${named("unknown")}.`] : []),
  ];
}

/** What one Divine bought then, which is what turns the plan's money into Exalted and Chaos. */
function rateLines(plan: ServedPlan): string[] {
  const rates = plan.document.prices.perDivine;
  if (!rates) return [];
  const parts = [
    ...(rates.exalted === null ? [] : [`${Math.round(rates.exalted)} Exalted`]),
    ...(rates.chaos === null ? [] : [`${rates.chaos.toFixed(1)} Chaos`]),
  ];
  return parts.length > 0 ? [`When the prices were taken, 1 Divine was ${parts.join(" or ")}.`] : [];
}

function CurrencyPrices({ plan }: { plan: ServedPlan }) {
  const { materials } = plan.document.prices;
  if (materials.length === 0) return null;
  return (
    <details>
      <summary className="cursor-pointer text-sm font-semibold text-neutral-200">Every currency price ({materials.length})</summary>
      <ul className="mt-1 grid gap-x-4 text-sm text-neutral-400 sm:grid-cols-2">
        {materials.map((m) => (
          <li key={m.id} className="flex justify-between gap-3">
            <span className="min-w-0 break-words">{m.label}</span>
            <span className={`shrink-0 tabular-nums ${m.status === "assumed" ? "text-amber-200" : ""}`}>
              {money(m.value, plan.exaltPerDivine)} · {priceSource(m)}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function otherLines(plan: ServedPlan): string[] {
  const { odds, handling, verdict } = plan.document;
  return [
    `Mod odds: ${odds.inferredTiers} tiers are inferred, not measured. The game publishes none.`,
    ...(handling ? [`Time assumed: ${handling.click} s per currency use, ${handling.reveal} s per reveal, ${handling.buy} s to buy a base, ${handling.sell} s to list an item.`] : []),
    ...(verdict.unchecked.length > 0 ? [`Not checked, no price: ${verdict.unchecked.join(", ")}.`] : []),
  ];
}

/** How much of the craft the steps cover, and what the shares on them are shares of. */
function Coverage({ doc }: { doc: ServedPlan["document"] }) {
  const solved = doc.plan;
  if (!solved) return null;
  const perBase = solved.coveredPerBase;
  return (
    <p className="text-xs text-neutral-400">
      {perBase === undefined
        ? `The steps shown cover ${percent(solved.covered)} of what happens to the ${lastBases(doc).slice(3)}; from ${solved.walks.toLocaleString("en-US")} simulated runs. Bases dropped on the way are not counted in the step shares.`
        : `The steps shown cover ${percent(perBase)} of the situations met on all the bases started, given-up ones included; from ${solved.walks.toLocaleString("en-US")} simulated runs.`}
    </p>
  );
}

export function HowSure({ plan, nowMs }: { plan: ServedPlan; nowMs: number }) {
  const doc = plan.document;
  const caveats = caveatsOf(doc);
  return (
    <Panel title="How sure is this" collapsible defaultOpen={false}>
      <div className="space-y-4">
        <SaleShares plan={plan} />
        <Notes lines={caveats.notes} />
        <List title="Price age" lines={[...priceLines(plan, nowMs), ...rateLines(plan)]} />
        <CurrencyPrices plan={plan} />
        <List title="What would change the answer" lines={closeCallLines(doc)} />
        <List title="Assumed" lines={caveats.assumptions} />
        <List title="Left out" lines={caveats.leftOut} />
        <List title="Odds and time" lines={otherLines(plan)} />
        <OddsNote doc={doc} />
        <Coverage doc={doc} />
      </div>
    </Panel>
  );
}
