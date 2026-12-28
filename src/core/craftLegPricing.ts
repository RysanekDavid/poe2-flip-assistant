import { createSearch, fetchListings, type TradeCred } from "../api/tradeClient";
import { TradeAuthError } from "../api/tradeErrors";
import type { Listing } from "../api/tradeListing";
import type { StatIndex } from "./statResolver";
import type { MaterialPrice } from "../db/craftQueries";
import { getDefaultLeague } from "./leagueState";
import type { ExchangeRates } from "./priceEngine";
import { LEG_SAMPLE, MIN_LEG_SAMPLES, floorValue, legFloorDiv } from "./craftValuation";
import type { CraftRecipe, RecipeLegSpec, RecipeStatSpec, LegReport, MaterialReportLine } from "./craftRecipes";
import { tradeSearchPageUrl, type StatFilter, type TradeQuery } from "../lib/tradeLink";
import type { StatOption } from "../api/tradeMeta";

/**
 * Per-leg trade2 I/O for the craft-margin engine: query assembly, listing → Div conversion, the
 * floor-percentile base pricing and the materials bill. Split from craftMargin.ts (which keeps
 * report assembly, persistence and scheduling) so both files stay under the size cap.
 */

// same normalization the stat catalog uses (strip '+', lowercase, collapse spaces)
const norm = (s: string): string => s.toLowerCase().replace(/\+/g, "").replace(/\s+/g, " ").trim();

/** Which catalog entry a spec means. A spec that names a group gets exactly that group; when the
 *  group is missing but the explicit twin exists we still search (a narrower filter would find
 *  nothing) — the caller marks it unresolved so the widening is visible and gates the report. */
function pickStat(s: RecipeStatSpec, matches: readonly StatOption[]): { pick: StatOption; exact: boolean } {
  const want = s.group ?? "explicit";
  const exact = matches.find((m) => m.group === want);
  if (exact) return { pick: exact, exact: true };
  const explicit = matches.find((m) => m.group === "explicit");
  // no group asked for: any catalog entry for the text is the stat the author meant
  if (s.group == null) return { pick: explicit ?? matches[0]!, exact: true };
  return { pick: explicit ?? matches[0]!, exact: false };
}

/** Resolve a leg's target mod texts to trade ids and assemble the search query. Texts the catalog
 *  can't resolve are returned in `unresolved` (never silently swallowed) so the caller can widen
 *  the search caveat AND suppress alerts — a renamed stat must not become an any-rare search.
 *  `opts.tier1Only` drops support (tier-2) stats for the relaxed result search. Mins are sent
 *  unchanged: a recipe's min is the sellable-tier floor (a +3 is not a +2), so widening it the way
 *  pasted-item valuation widens a roll would price a lower tier. */
export function legToQuery(
  leg: RecipeLegSpec,
  idx: StatIndex,
  opts: { tier1Only?: boolean } = {},
): { query: TradeQuery; unresolved: string[] } {
  const filters: StatFilter[] = [];
  const anyOf: NonNullable<TradeQuery["anyOf"]> = [];
  const unresolved: string[] = [];
  for (const s of leg.stats) {
    if (opts.tier1Only && s.tier === 2) continue;
    const matches = idx.byText.get(norm(s.text));
    if (!matches || matches.length === 0) {
      unresolved.push(s.text);
      continue;
    }
    const { pick, exact } = pickStat(s, matches);
    if (!exact) unresolved.push(`${s.text} [no ${s.group} stat — searched as ${pick.group}]`);
    // one text can name several trade stats (local vs global crit, per-class "more Spell Damage"):
    // picking one would search the wrong stat for this item class, so ask for any of them
    const twins = matches.filter((m) => m.group === pick.group);
    const bounds = { min: s.min, ...(s.max != null ? { max: s.max } : {}) };
    if (twins.length > 1) anyOf.push({ min: 1, filters: twins.map((m) => ({ id: m.id, ...bounds })) });
    else filters.push({ id: pick.id, ...bounds });
  }
  const query: TradeQuery = {
    name: leg.name,
    type: leg.type,
    category: leg.category,
    rarity: leg.rarity,
    ilvlMin: leg.ilvlMin,
    ilvlMax: leg.ilvlMax,
    pdpsMin: leg.pdpsMin,
    esMin: leg.esMin,
    evMin: leg.evMin,
    arMin: leg.arMin,
    // comparables default to uncorrupted (a corrupted result isn't reforge-able) — putrefaction
    // results set true (the omen corrupts), vaal gambles "any" (their outputs mix both)
    corrupted: leg.corrupted === "any" ? undefined : (leg.corrupted ?? false),
    online: true,
    stats: filters,
    ...(anyOf.length > 0 ? { anyOf } : {}),
  };
  return { query, unresolved };
}

/**
 * Listing price → Divine, per unit (a note prices one unit; legs are single items). Divine/exalt/chaos come from the league rate ladder (cx → ninja →
 * scout); small currencies (alch, aug, regal… — exactly what junk base listings are priced in)
 * use the ninja exchange value of that item. NaN when nothing knows the currency (dropped).
 */
export function listingDiv(
  amount: number,
  currency: string,
  rates: ExchangeRates,
  currencyDiv: ReadonlyMap<string, number>,
): number {
  if (currency === "divine") return amount;
  if (currency === "exalted" || currency === "exalt") return amount / rates.exaltPerDivine;
  if (currency === "chaos") return amount / rates.chaosPerDivine;
  const unit = currencyDiv.get(currency);
  return unit != null ? amount * unit : NaN;
}

/** Per-scan context for pricing legs. Rates are required: buildReport skips the tick (transient)
 *  before any leg is priced when no rate source answers. */
export interface LegContext {
  idx: StatIndex;
  rates: ExchangeRates;
  cred: TradeCred;
  currencyDiv: ReadonlyMap<string, number>;
}

/** Up to LEG_SAMPLE cheapest priced listings for a query: 1 search + ≤4 fetches. */
async function sampleListings(
  query: TradeQuery,
  cred: TradeCred,
): Promise<{ total: number; listings: Listing[]; searchUrl: string }> {
  const search = await createSearch(query, "asc", cred);
  const ids = (search.result ?? []).slice(0, LEG_SAMPLE);
  const listings: Listing[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    listings.push(...(await fetchListings(ids.slice(i, i + 10), search.id, cred)));
  }
  return { total: search.total ?? listings.length, listings, searchUrl: tradeSearchPageUrl(getDefaultLeague(), search.id) };
}

/** A leg the market itself failed to price (too few usable asks) — a real finding about the
 *  market. Any OTHER error from a leg (transport, 429, a rate governor giving up) is transient. */
export class LegFloorError extends Error {}

/** Price one leg at `pctl` of its floor-passing asks. Throws (→ "leg-failed", naming the leg)
 *  when fewer than MIN_LEG_SAMPLES asks clear the floor, so a junk price never reaches EV. */
export async function priceLeg(leg: RecipeLegSpec, pctl: number, ctx: LegContext): Promise<LegReport> {
  const { query, unresolved } = legToQuery(leg, ctx.idx);
  const { total, listings, searchUrl } = await sampleListings(query, ctx.cred);
  const priced = listings.filter((l) => l.price && l.online);
  const divs = priced.map((l) => listingDiv(l.price!.amount, l.price!.currency, ctx.rates, ctx.currencyDiv));
  const { value, kept, dropped, floorDiv } = floorValue(divs, pctl, legFloorDiv(leg, ctx.rates));
  if (kept < MIN_LEG_SAMPLES) {
    throw new LegFloorError(
      `${leg.label}: only ${kept} ask(s) at or above the ${floorDiv.toFixed(3)} Div floor (need ${MIN_LEG_SAMPLES}); ` +
        `${total} listed, ${listings.length} sampled, ${dropped} below the floor — leg not priced`,
    );
  }
  return {
    priceDiv: value,
    samples: kept,
    total,
    searchUrl,
    outliersDropped: dropped,
    unresolvedStats: unresolved,
    icon: priced.find((l) => l.icon)?.icon ?? null, // real item art for the recipe card
    floorDiv,
    percentile: pctl,
    sampled: listings.length,
    method: "floor-percentile",
    band: null,
    relaxed: false,
    unrated: 0,
  };
}

/**
 * Pure: price a recipe's materials from the snapshot map. A material with neither a live snapshot
 * nor a manualPriceDiv fallback is reported in `missing` so the caller can fail loud (status
 * "missing-materials") instead of silently pricing it at zero.
 */
export function priceMaterials(
  recipe: CraftRecipe,
  prices: Map<string, MaterialPrice>,
): { lines: MaterialReportLine[]; missing: string[] } {
  const lines: MaterialReportLine[] = [];
  const missing: string[] = [];
  for (const m of recipe.materials) {
    const p = prices.get(m.material.id);
    let unitDiv: number | null = null;
    let source: "ninja" | "manual" = "ninja";
    let ageMin: number | null = null;
    if (p) {
      unitDiv = p.priceDiv;
      ageMin = p.ageMin;
    } else if (m.manualPriceDiv != null) {
      unitDiv = m.manualPriceDiv;
      source = "manual";
    } else {
      missing.push(m.material.id);
    }
    lines.push({
      id: m.material.id,
      label: m.material.label,
      qty: m.qtyPerAttempt,
      unitDiv,
      totalDiv: unitDiv != null ? unitDiv * m.qtyPerAttempt : null,
      source,
      ageMin,
      ...(m.countUnknown ? { countUnknown: true as const } : {}),
    });
  }
  return { lines, missing };
}

export interface LegFailure {
  error: string;
  transient: boolean; // transport / rate-limit, not a verdict about the market
}

/** Price one leg with `price`, turning a failure into a classified LegFailure instead of an
 *  exception. Only LegFloorError is a market verdict; everything else is transient — except a
 *  rejected cookie, which fails every later search too and so must stop the whole scan. */
export async function tryLeg(price: () => Promise<LegReport>): Promise<LegReport | LegFailure> {
  try {
    return await price();
  } catch (e) {
    if (e instanceof TradeAuthError) throw e;
    return { error: e instanceof Error ? e.message : String(e), transient: !(e instanceof LegFloorError) };
  }
}

export const isFailure = (x: LegReport | LegFailure): x is LegFailure => "error" in x;
