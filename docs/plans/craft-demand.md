# Craft picks by profit, sale speed and demand

Owner-approved 2026-12-25 (D1 and D2). Extends `craft-item-window.md`: D1 is its M3 + M4.

Four questions decide whether a craft is worth it, and each has its own source:

| Question | Source |
|---|---|
| What does the item ask for? | trade2 comparables (done) |
| What does a try cost, how often does it hit? | recipes, planner, exchange prices (done) |
| How fast does it leave the market? | repeated trade2 checks (D2) |
| How many players want it? | build data (D3, D4; supplied by the owner) |

## Milestones (one PR each)

| # | Scope |
|---|---|
| D1 | Budget pick: attempts, chance of at least one hit, average profit, price confidence; own base / sale price where the scan has none. |
| D2 | Sale speed: re-check about 10 finished-item listings per recipe after 24 h, rank by profit × share gone, warn on "expensive but barely moves". |
| D3 | Build data: `tools/build_stats` (PR #155) reads mods, tiers and combinations by craft-catalog mod id; the app reads one anonymised committed file with league, date, source and sample size. |
| D4 | Recipes for your ascendancy with "worn by X% (n = …)" per mod; hidden under 30 builds. Warn when almost nobody wears it. |

## D1 rules

- Profit assumes you stop at the first hit. Counting every affordable attempt as its own sale would let
  a 1-exalt base win with sales the market could never absorb.
- Under a 50% chance of any hit, a recipe is listed as risky, not recommended.
- The first attempt needs whole orbs in hand, the same figure the recipe list compares with the budget;
  further attempts cost the average.
- Attempts are capped at the number of bases listed at the last scan.
- A scanned price always beats a typed one. A typed price is labelled, kept per league in the browser,
  and not ranked after 3 days.
- Every recipe that is not offered is counted with the reason.

## D2 rules

- trade2 cannot tell sold from delisted or repriced, so the UI says "gone in 24 h", never "sold".
- No percentage under 20 checked listings: "not enough data".
- Reuse `src/core/snipeOutcomes`, which cross-checks that a fetch really tells gone from listed.
- The Coach mirrors the ranking (`services/coach/src/tools/craft_gate.py`, golden fixture), so a ranking
  change lands in both.

## Where build data comes from

Decided 2026-12-25: the owner collects the build data and hands it over; the app and its agents do not
collect it. D3, D4 and the Lightning Deadeye recipes (PR #158) wait for it.
