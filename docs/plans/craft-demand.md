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
| D3 | Build data: `npm run craft:demand` counts, per ascendancy, who wears what each recipe makes; the app reads one anonymised committed file with league, date and sample size. |
| D4 | A recipe is marked hot for a class, a class picker filters the list, and every hot kind of item gets a recipe. |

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

## D3 + D4 rules (changed 2026-12-28)

- The owner decided: no percentages in the UI. What matters is that an item is hot for a class, and above
  all the craft recipe for it.
- Hot = at least 15% of an ascendancy's sampled characters wear the kind of item the recipe's result leg
  describes: its tier 1 stats and its DPS, Energy Shield, Evasion and Armour floors. Tier 2 stats, item
  level and how the modifier got there are ignored.
- Each count stores a digest of the leg it was made for. Change the leg and `testCraftDemand.ts` fails until
  `npm run craft:demand` runs again.
- A route nobody showed end to end says so ("unverified"); evidence is in `docs/research/hot-item-routes.md`.

## Where build data comes from

The owner collects the build data and hands it over; the app and its agents do not collect it. First
delivery 2026-12-28: 10,871 characters, level 95+. The raw files hold account names and stay outside the repo.
