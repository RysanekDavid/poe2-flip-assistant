# Affixsmith compared with our craft tools

Accessed 2026-12-25. Public pages only; no binary was downloaded or run, and nothing was copied into
the app. Statements about Affixsmith are what its own docs, screenshots and source pages say, not
tested behaviour. Lines marked **Inference** are ours. Our `file:line` references are relative to
`src/` on branch `research/recipes-1.0`.

## Sources

| Id | Page |
|----|------|
| R | [README](https://github.com/ThirstyFishX/affixsmith) |
| F | [docs/features.md](https://github.com/ThirstyFishX/affixsmith/blob/main/docs/features.md) |
| V | [releases](https://github.com/ThirstyFishX/affixsmith/releases), pages 1-3 |
| S | [project site](https://thirstyfishx.github.io/affixsmith/) |
| P | [docs/privacy.md](https://github.com/ThirstyFishX/affixsmith/blob/main/docs/privacy.md) |
| D | [data/README.md](https://github.com/ThirstyFishX/affixsmith/blob/main/data/README.md), [THIRD-PARTY-NOTICES.md](https://github.com/ThirstyFishX/affixsmith/blob/main/THIRD-PARTY-NOTICES.md), [LICENSE](https://github.com/ThirstyFishX/affixsmith/blob/main/LICENSE) |
| C | [CONTRIBUTING.md](https://github.com/ThirstyFishX/affixsmith/blob/main/CONTRIBUTING.md) |
| M | [src/core/simulate.ts](https://github.com/ThirstyFishX/affixsmith/blob/main/src/core/simulate.ts), [src/ui/make.tsx](https://github.com/ThirstyFishX/affixsmith/blob/main/src/ui/make.tsx) (read through a summariser) |
| I | screenshots `docs/make.png`, `docs/price.png`, `docs/craft.png` |

## Basics

- A Windows 10/11 desktop overlay (Electron), free, no account, English and Turkish. Repo created
  2026-12-18, latest release v0.31.4, updated several times a day (R, V).
- **Licence.** Code: MIT. `data/` is **not** MIT: it contains PoE2DB material and each file as a
  whole is shared under **CC BY-NC-SA 3.0** (keep the notice, no commercial use, share changed
  versions under the same licence; the same applies to the copies on the `data` branch) (D). Game
  content belongs to GGG.
- **Instagram.** `instagram.com/tf.affixsmith` **is linked** from the README and from the project
  site (R, S), so the link to the project is confirmed by the project itself. We did not open
  Instagram, so its content is unchecked.
- **Data** (R, D): mods, tiers, texts from RePoE-fork; mod weights and essence/alloy/liquid
  guarantees from PoE2DB; currency prices from GGG's hourly Currency Exchange summary; uniques and
  the rest from poe2scout; "wanted mods" from a hand-written guide, not sales data; listings from
  the trade site's undocumented search service.
- **Odds** (R, M): estimates from PoE2DB weights, because the game publishes none. Jewels, flasks,
  charms, Waystones, Tablets and Relics have no weights, so all mods count as equal and the app says
  so. Well of Souls and Vaal outcomes are also uniform. Costs are averages; one try can cost half or
  three times as much.

## 1. Main flows

### Price an item (F, S, I)

1. Hover the item in game, press Ctrl+G. The app asks the game to copy the item text.
2. On the first ever search it asks for consent.
3. It ticks the mods that matter (hand-written guide) and runs one search.
4. You see an estimate with a range, a list of the cheapest listings, and your item as the top row.
5. Ticking another mod or changing a number **re-sorts the listings already fetched** and costs no
   search; the button says when a search would be needed.
6. Opening a listing shows its item with the difference per line against yours.

Stacks, uniques and orbs show a known list price without a search. A separate key reads a stash tab,
inventory or Ritual Favours from one screenshot and draws prices over the game.

### What an item can become (F, I)

Ctrl+Alt+C on the item. Tabs: **How to** (how it was probably made, and ways to make one like it,
cheapest first, "valuable mods only" or "exact copy"), **Possible mods** (every mod that can still
land, grouped by demand, with a percentage and the price of one try), **Methods** (grouped by goal
such as "add a mod", with risk level and materials).

### How to get there (F, S, I)

Numbered steps with material, chance, price of one, and what to do on a different result. You copy
the item again after a step and it tells you the next one.

### Editing the item card: "Craft it yourself" (F, V, M, I)

1. Press a mod: **Remove**, **Replace** or **Reroll value**. Press a free prefix/suffix: **Add**.
2. A searchable list opens. Mods that clash are greyed with the reason; each tier has a chance.
3. Under the card: whether it is possible, the steps and average cost.
4. If crafting on this item costs more than about 1.5 times a fresh craft (and over 5 Exalted more),
   it says starting over is cheaper and lets you switch between both plans.
5. Per-change undo and "Undo all changes". Hidden mods must be revealed before other edits.

### Practising on a copy (F, M)

"Try it here first" runs the step on a copy; the real item is untouched. Results are random draws:
ordinary additions use the weights, removals are random, Vaal and Well of Souls results are uniform.
You pick currency and omens, never the random result (at the Well you choose among three offers).
Then it gives the next step, also after a miss. Sanctification, Blessed, Homogenising and Chaotic
omens and Vaal on Waystones are not modelled. **Inference:** it is a trial of single steps, not a
"how often does my budget run out" calculation; we found no budget feature.

### Trade search limits (R, V)

- One press is at most one search; nothing searches, refreshes or retries on its own.
- 12 searches in the bucket, one back every 15 s, at most 14 in five minutes; after 150 in six hours
  they refill more slowly (site limit 600). The counter survives restarts.
- The author reports that a little above 14 in five minutes the site closes the connection for ten
  minutes without warning; the limit was 22-26 in earlier versions (V).
- It backs off on the site's own headers, on blocks and on a human check, and never tries to get
  round one. The header meter shows searches left and time to the next one.

### "Is it allowed?" (R, C)

Own claims: no memory reading, no game files changed, no login. It presses two things, once per
key press: it completes the game's copy shortcut, and optionally types `/hideout`. It reads the
clipboard once per press, takes one screenshot per stash/army press, and reads three kinds of game
log lines only if the campaign guide is on. It states that **listings in the app do not meet GGG's
"documented APIs only" rule**, calls the risk low but not zero, and offers "Open on the site"
instead. It also says GGG has not approved the app.

## 2. Feature comparison

| Feature | Affixsmith | Ours today | Gap |
|---|---|---|---|
| Get an item in | Hotkey over the game item | Paste box: `components/market/pricecheck/PriceCheckTool.tsx:133`, `components/craft/moves/CraftMovesTool.tsx:87` | One extra Ctrl+C / Ctrl+V. A web app cannot and should not do more |
| Price a rare | Tickable mods, listings list, per-line compare | Price-book reference, then one live value on click: `core/pricecheck/rare.ts:33`, `core/pricecheck/rare.ts:56` | **No mod choice, no listings shown** |
| Search budget shown | Meter with refill timer | Retry countdown after refusal; 10 live values per hour per user: `core/tools/modpool/liveLimit.ts:13` | No "searches left" before the click |
| Show a pasted item | Game-like card | State card (slots, tiers, flags): `components/craft/moves/ItemStateCard.tsx:61` | Read-only, and not the game-like window |
| Edit that item | Press mod: remove/replace/reroll; press free slot: add | Editing exists only for a blank base you build: `components/craft/planner/ItemTooltip.tsx:113`, `:135`, `:170` | **Cannot start from the item you own** |
| Pick a mod | List with chance per tier | Drawer with search and tier ladder: `components/craft/planner/ModPicker.tsx:177`, `TierLadder.tsx:10` | No chance in the picker |
| What it can become | All mods with %, grouped by demand | Three ranked moves, no odds, links out: `components/craft/moves/MoveCards.tsx:21` | We refuse invented odds here; the planner does estimate them |
| Value of a result | Price of an item like this | "value this outcome", net if it hits: `components/craft/moves/MoveCards.tsx:45` | Comparable or better |
| Plan steps | Steps, chance, cost, fail branch | Same plus odds band, formula, provenance grade, per-step item window with diff: `core/tools/planner/plan.ts:168`, `components/craft/planner/StepCard.tsx:199` | We are ahead |
| Step preview in recipes | Not described | `components/craft/StepItemsPanel.tsx:20`, `components/ui/item/ItemWindow.tsx:70` | We are ahead |
| Pools "any k of n" | Not described | `lib/tools/craftPlannerContractStart.ts` (`targetGroupSchema`) | We are ahead |
| Cheaper alternatives | "Start over is cheaper" | Clean vs bought base `components/craft/planner/StartCompare.tsx:121`; cheaper targets `AlternativeChips.tsx:50`; base search `BuyLink.tsx:15` | We cannot compare against **keep crafting my item** |
| Guided run | Copy the item again after a step | Done/failed runner with retry jumps: `components/craft/GuideRunner.tsx:85`, `planner/PlanSession.tsx:72` | After a miss we do not know what you rolled |
| Practice copy | Random trial per step | None | Missing |
| Budget limit | None found | None found in planner or recipe UI | Open for both |
| Stash / loot filter / campaign / army / Turkish | Yes | Stash worth and regex tools exist; no overlay, filter editor or campaign overlay | Out of scope for a web app |

### Elsewhere (public landing pages only)

- [poe2craft.com](https://poe2craft.com/): imports a whole build (PoB or Mobalytics), a standalone
  simulator, a codex, saved plans in the browser with a copy link.
- [poe2craft.xyz](https://poe2craft.xyz/): recipes from creators in three price levels with
  failure flowcharts and simulated average cost, an emulator for any base, board and changelog.

## 3. Three ideas worth building

Ranked by value for a limited budget against effort. Example player: 80 Chaos Orbs, Lightning Arrow
Deadeye, who wants bow %phys, flat phys and lightning, attack speed and projectile or attack levels,
and a quiver with bow damage, projectile speed and +1 projectile (see `builds-1.0-gear.md`,
"Lightning Arrow Deadeye", for sources).

### Idea 1: "My item, what now?" (paste, tap a slot, see the way)

**Player sees.** The pasted bow as our item window. Tapping a filled mod offers *keep* or *replace*;
tapping an open slot offers *fill with*. Under it: the steps, their cost, a line "fits / does not fit
80 Chaos", and two other choices priced beside it: fresh base, or buy a finished one.

**Stage A (small).** Make `ItemStateCard` slots clickable and filter the already computed legal moves
by intent (add to this side, free this slot, change this mod), with material cost. No new odds.
**Stage B (large).** Plan from the owned item.

**Reuses.** `core/tools/craftmoves/affixMatch.ts:58`, `:177` (paste to matched mods),
`moves.ts:82` (legal moves), `ModPicker`, `ItemWindow`, planner state with junk affixes
(`core/tools/planner/state.ts:52`, `:62`), `StartCompare`.

**Missing.** An `owned` start next to `clean` and `bought` in `planStartSchema`; a mapper from the
matched item to `PlanState`; a check that every method is legal from an arbitrary Rare (locked,
corrupted, fractured, crafted, desecrated); the budget line and the Chaos conversion.

**Risks.** Removal from an arbitrary item is countable, but what gets added is still an estimate
without published weights: keep bands and grades. Unmatched mod lines must block stage B, not be
guessed. No trade calls needed, so no rate risk. Paste only, so no game-rule risk. Search time on
messy items may exceed the planner budget (`plan.ts:54`).

**Scope.** A: `moves/ItemStateCard.tsx`, `moves/CraftMovesTool.tsx`, one new intent filter, tests
(3-4 files). B: `craftPlannerContractStart.ts`, new `planner/ownedStart.ts`, `methodsStart.ts`,
`plan.ts`, plan API route, `PlannerTool`/`useBuilder`, golden tests (8-10 files).

### Idea 2: "Is buying cheaper?" (tick the mods, see the listings)

**Player sees.** Under Price check: the item's mods with checkboxes and minimum values, "1 search"
on the button and searches left this hour, then the cheapest comparables as small rows. Opening one
shows it next to yours with per-line differences. With 80 Chaos this answers "buy the quiver instead
of crafting it". It also works from a planner target.

**Reuses.** `core/comparableValuation.ts:63` (`buildPlan`), `:99` (`listingToItem`), `:159`;
`core/pricecheck/rare.ts`; `liveLimit.ts`; `ItemWindow`; `BuyLink`.

**Missing.** Returning the fetched listings to the client (today only the aggregate), a chosen-stats
override, a remaining-slots read on the limiter, local re-filtering.

**Risks.** Same undocumented trade2 service and per-user POESESSID as today; only click-driven, one
search per press, through `tradeRateLimit` and `tradeMeter`. Our live value does one fetch, which we
cap at 10 listings (`core/tools/craftmoves/moves.ts`), so local filtering has little to work with:
say "filtering these 10", never imply the whole market. Asks are not sales.

**Scope.** `lib/priceCheckContract.ts`, `core/pricecheck/rare.ts`, the live route,
`PriceCheckTool.tsx`, two new components (mod ticks, listing rows), `liveLimit.ts` (6-8 files).

### Idea 3: "Dry run" with your money

**Player sees.** On a finished plan: "Out of 1,000 dry runs with 80 Chaos, about N finish; typical
stop: step 3", shown as a range, plus one "roll once" button that walks the plan on a copy with the
item window updating and a running spend.

**Reuses.** The planner's transition edges and their odds (`core/tools/planner/methods.ts:22`,
`odds.ts:20-31`), `planItemView`, `ItemWindow` diff, `GuideRunner`.

**Missing.** A seeded sampler over the chosen policy (pure, server or worker), outcomes for junk
rolls concrete enough to draw, stop-at-budget, run at both ends of the odds band.

**Risks.** Unknown weights: one precise "63%" would be false certainty, so show the band from the low
and high odds and keep the estimate grade. Unmodelled mechanics must disable the dry run for that
plan with the reason. No external calls, so no rate or GGG-rule risk. CPU cost needs a cap.

**Scope.** New `planner/simulate.ts` and test, contract field or new route, `PlanSummary.tsx`, one
new dry-run component (5-6 files).

**Order.** 1A first (cheap), then 3 (contained, and nothing we read offers it), then 2, then 1B.
**Inference:** by value alone 1B ranks first; by value per effort it comes last of the four pieces.

## 4. What we should not do

| Affixsmith does | Why we should not |
|---|---|
| Sends key presses (copy, `/hideout` with Enter) and overlays the game | Needs a desktop app, adds GGG-rule exposure, and Enter can send half-typed chat or confirm a dialog (their own warning, R). Our contract: never automate the game |
| Reads the screen and the game log | Same platform problem; a web app has no honest way to do it, and picture recognition produced wrong prices (V, v0.31.4) |
| Uses PoE2DB mod weights and shows single percentages such as "3.2%" (I) | Weights are not published by the game. We show estimates with band and formula. Their data files are non-commercial and share-alike: do not import them |
| "In high demand" from a hand-written list (I, R) | Reads like market evidence but is not. Use our price data or grade the claim |
| Tunes its limit just under the observed block point | We have a shared server IP and account-scoped budgets; stay with header-driven pacing and lower per-user caps |
| Broad extras (filter editor, campaign guide, army solver) | Outside a limited-budget crafting and trading product |

One point where their stance is stricter than ours: they refuse any POESESSID, citing GGG's warning
that it gives nearly full account access on the website (P). We store it encrypted per user. That is
a standing risk to keep visible; idea 2 increases its use, ideas 1 and 3 do not need it.

## Not checked

The GitHub API request was denied by the sandbox, so stars, issues and the file tree are not
reported. We did not verify their odds, prices or rule claims against the game.
