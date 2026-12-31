# PoE2 Coach

PoE2 Coach helps endgame Path of Exile 2 players decide whether to investigate a
market flip, a curated craft, or a farming basket. It combines observed market data, manual
trade comparables, deterministic item inspection, and an evidence-linked read-only Coach.
It never buys, sells, whispers, clicks, or controls the game.

> Screenshot intentionally omitted from the release candidate until a sanitized demo account is
> available. Do not publish screenshots containing Settings, account names, stash tabs, whispers,
> cookies, net worth, or credentials.

## Product

The tab strip is grouped by player job: **Home** · Farm, Flips, Craft (earn) · Trade, Stash
(prices and my items) · Regex, Learn (tools and knowledge) · Coach. Alerts sit behind the header
bell and Settings in the header; old `?tab=wealth`, `?tab=patches` links still land.

- **Home:** "what do you want to do today?" — one card per goal, each with today's top pick from
  the page it opens (hottest strategy, top ranked flip, best buy, net worth, newest
  patch), or a plain sentence saying why there is none.
- **Flips:** Currency Exchange flips — observed market history, risk-adjusted flip heuristics
  ("Best flips now" and "All flips"), alerts, manual position tracking, and a panel in a league's first days. Item prices live in
  Trade › Prices; the rate converter sits in the header, and on narrow screens with the rates on Home and in Prices.
- **Trade:** every item's price (exchange items and uniques), a paste-an-item price check, and
  **Opportunities** — what to buy on the trade site now: still-live snipe cards from the read-only
  autosnipe scanner, its closest near-misses, and uniques whose price rises while listings fall,
  all inside a budget taken from your net worth. Opening a unique spends one trade search
  (10 per hour per user, shared with Mod pool live values); nothing searches in the background for it.
- **Farm:** **Strategies** (the default) — one card per way to farm maps: the 7-day price move of
  its drops, two drops at today's price, Budget / Build / Complexity bars rated against a fixed
  scale with a cited reason each, and a drawer with the full atlas setup, a Regex › Waystone link,
  the priced loot and the risks. **Bosses** — pinnacle bosses by net per kill. No Div/hour
  anywhere: drop rates are unknown and nothing measures a player's pace.
- **Alerts** (the header bell; its "All alerts & delivery" link opens the page): one feed for snipes (full item card, whisper, trade link), spreads
  and league news, with per-type ticker / sound / desktop-popup / Discord routing.
- **Craft:** curated recipes as step-by-step guides (hot items first, then by item type) with
  today's unit price per material, and a log of your own attempts. Each recipe shows its sources
  (creator, date, link), the patch it was checked on, an amber "last checked on" badge when newer patch notes or a
  RePoE refresh touch an item it uses, and per-step legality (floors, rarity, ilvl gates, omen
  pairing). Plus next moves for a pasted item and a mod pool with prices. Profit figures, odds,
  the recipe scan and the Planner are off while the calculation is rebuilt.
- **Stash** (Wealth until 2026-10-01): opt-in read-only valuation of a user's public stash tabs, and what to sell, list or hold.
- **Learn (new players):** "What is this?" item lookup (catalog text, live price, sell route,
  pick-up rule of thumb), a claim-graded currency primer, an atlas progression checklist with
  per-account progress and the patch notes (one card per version with hotfixes and item data changes). New accounts start in **Beginner** nav (Home · Farm · Trade ·
  Learn, the rest under More tools); pre-existing accounts keep **Advanced**; Settings › Mode switches.
- **Coach:** authenticated LangGraph sidecar with market, knowledge, game-data, and optional
  recent-web tools. Every answer exposes tool/source evidence and a human-verification boundary.
  Item names in answers are hoverable chips with game art, in-game text and any live price.

## Architecture

```mermaid
flowchart LR
  Browser -->|authenticated HTTPS| Caddy
  Caddy -->|127.0.0.1:3000| Next[Next.js 15]
  Next --> SQLite[(SQLite market + user data)]
  Next -->|127.0.0.1:8000| Coach[FastAPI + LangGraph]
  Poller[Node poller] --> Ninja[poe.ninja]
  Poller --> Trade[Path of Exile trade2]
  Poller --> SQLite
  Coach --> SQLite
  Coach --> KB[Curated Markdown KB]
  Coach --> RePoE[Integrity-checked RePoE snapshot]
  Coach --> OpenAI[OpenAI API]
  Coach -. optional .-> Tavily[Tavily recent web]
```

Caddy is the only public listener. Next and Coach bind to loopback. User-specific POESESSID
values are encrypted at rest; the Coach receives no product decryption key and its tools never
query credential columns.

## Data boundaries

| Source | Use | Important limitation |
|---|---|---|
| poe.ninja | Reference mids, volume, history | Aggregated observation; not executable bid/ask. |
| trade2 | Listings, craft comparables, boss-unique fallback prices | An ask can disappear and is not a guaranteed sale. |
| poe2scout | Unique-item market flow | Aggregated signal, not a live listing. |
| SQLite snapshots | Historical trends | Observed history; legacy `chaos_equiv` values are Divine. |
| Curated KB | Stable mechanics and warnings | Patch-sensitive; confidence labels must be preserved. |
| RePoE 4.5.5.2 | Bases, modifiers, tiers and item descriptions | Compatibility data, not exact crafting probabilities. |
| Tavily | Recent public-web evidence | Optional and lower authority than primary/game data. |

A flip score is a heuristic, a "target" is only a preset order margin, and FarmAdvisor is basket heat rather than Div/hour. Players must verify
item state and prices in-game.

## Local setup

Requirements: Node.js 22+ (24 LTS recommended, see `.nvmrc`), npm, SQLite, and `uv`. Copy the web/poller template to `.env.local`
and the isolated Coach template to a private local path. Never commit or print either file.

```bash
npm ci
uv --cache-dir services/coach/.uv-cache --directory services/coach sync --locked
npm run db:migrate
# Set COACH_ENV_FILE to the private Coach env path in this shell, then:
npm run dev
```

Refresh committed deterministic game data only as an intentional feature update:

```bash
npm run sync:poe2-data
npm run verify:poe2-data
npm run sync:entities   # entity catalog: item art + game text behind the Coach's item chips
```

### Craft plan screen

Craft → Craft plan shows solved plan documents. The app never runs the solver (a plan takes about
100 seconds): write a document with `npm run craft:plan-bow -- … --json <file>` (see `AGENTS.md`), put
the documents in a folder and run `npm run craft:publish-plans -- --from <folder>`. It packs them into
`src/data/poe2/craft/plans/` without the engine's own notes, and they ship with the next release.
`CRAFT_PLANS_DIR` reads another folder instead (on every request, no restart needed); set but empty it
turns the planner off. Without a file, or with only damaged files, the tab shows the
"planner is off" notice; a damaged file is named on the screen and its detail only logged. The newest
20 files are read. Where a plan folder is set, a call that fails shows the error with a retry button
instead of that notice.

With more than one plan the tab first asks which bow: one to sell, or one to use. Only a light list
is sent first (each plan without its steps); the chosen plan is fetched whole. Each card shows the
finished item, what it costs, the money that is enough 8 times in 10, the time and the bases, and the
choice is kept in the browser. Of several files for one goal and league only the newest is offered.
A plan to use also says whether to buy instead, from the document's `buying` block: the craft cost
and average physical DPS of the bow the steps make, the same for the one that just meets the goal
where the two differ, and the asks of the named items near it (folded). Money is shown with the time
it takes, and both together at the hourly price the plan was solved with. Where nobody measured a
comparable item it says so and gives the price buying has to be above for crafting to pay. Where
another start takes less money but more time than the plan's, the page says so. Where the search
behind a price did not ask for a wanted mod, the mod is named. A sale plan puts the money needed, the
profit per base and per sale and how often a sale loses money together, with how many of the listed
bases are worth buying. No profit per hour is shown. Only text the document marks for players leaves
the server.

A sale plan shows the profit per base with the chance that the first sale loses money. A price the
plan marks as assumed is warned about where it could change the advice; where the engine tried other
prices and none did, the page says so calmly. A goal plan (`npm run craft:plan-goal`) shows cost and
time instead; an older one whose cost counts on selling failed items is refused.

The craft is followed one card at a time ("Follow along"): the item in hand, what to click and, under
"What did you get?", one button per result that opens the next card. At a reveal the options are
listed by name in the order to take them. A result the card does not list can be found by ticking the
wanted mods the item has, narrowed by how many unwanted prefixes and suffixes it has; where the plan
has no step it says so and offers a new base. Situations the plan tells in short are followed the
same way, and the card says how often a result with a step goes unlisted. Results the engine words
alike are told apart by what the unwanted mod reads, or shown as one line where the document shows no
difference. Where a line names a mod that blocks a wanted one, the mods that do so are listed above
the results, and the blocked mod is named by the least the plan takes of it. A line says that a mod
blocks nothing, or which mod it blocks, only where that holds for every item it covers. A session
tally (bases, uses, money beside the plan's average and 8-in-10 budget) and the position are kept in
the browser's `localStorage`, per goal and league; a newer solve of the plan starts the session over
and says so. The whole list of situations stays folded under "All situations".

Each step says when it applies, what to click (the game's own text for each currency) and where one
use leads, and the page lists what to have ready. Only notes the document marks for players are
shown. Situations without a step are said to be missing, with what to do then. Documents made before
these fields still show, with less on them. Each base to buy has a link to the official trade site with the search its price came from
(the link is built in the app; opening it is the player's own request). Prices older than the
engine allows (currency 2 h in a league's first week and 6 h later, bases 6 h and 24 h) show their age
and a warning.

### Active league

The tracked PoE2 league resolves as: `app_settings.league` (database, set by the owner in the
UI) > `LEAGUE_NAME` env > built-in default. A poller job runs every six hours: the league LIST
comes from GGG's public trade2 `/data/leagues` (cached 1h and shared by web + poller; a failed
refresh keeps the last good list and shows its age in System; no list at all fails loudly).
GGG flags no current league and publishes no dates, so both are **derived** from our stored
Currency Exchange history: the current league is the listed softcore challenge league with the
most Divine traded over the last 24h, and its start is the first exchange hour it traded in (when
our record reaches back that far). When the derived league differs from the tracked one, an alert
fires and the dashboard banner offers the owner a one-click switch — no redeploy or env edit
required. poe.ninja and poe2scout are not consulted for leagues.
`LEAGUE_NAME` is only the cold-start fallback for a fresh database.

Market data is league-scoped, so switching **deletes nothing**: every league keeps its own
price history, sparks, valuations, price-book observations and stored craft reports, and
switching back restores the full picture. On a switch the app also pulls Divine/Exalted/Chaos
rates straight from GGG's public Currency Exchange digest, so the new league has working rates
before the poller's first cycle. Base rates resolve `cx` (GGG, ≤2h old) → `ninja` (our own
snapshots) → `scout` (≤24h old); the header strip names the source and its age.

## Verification

Contributor and agent conventions, and the full CI test list, are in [AGENTS.md](AGENTS.md).

```bash
npm run lint
npm run typecheck
npm run test:coach
npm run test:middleware
npm run test:demo-user
npm run test:league
npm run test:market-league
npm run test:rates
npm run build
COACH_DISABLE_DOTENV=1 uv --cache-dir services/coach/.uv-cache --directory services/coach run pytest
```

Additional domain tests are exposed in `package.json`. After editing recipe data or refreshing
game data (`sync:poe2-data` + `sync:entities`), run `npm run craft:audit-recipes` and commit
`src/data/poe2/craft/recipe-audit.json`; `npm run test:craft-provenance` fails until it matches.
Product smoke tests and the separate
certification benchmark are different artifacts: the public certification eval repository is
[poe2-flip-coach-certification](https://github.com/RysanekDavid/poe2-flip-coach-certification).
Its frozen results must not be presented as an evaluation of this integrated product.

## Deployment and Demo Day

Production uses an atomic release directory, a `current` symlink, systemd, and Caddy Automatic
HTTPS configured by `SITE_ADDRESS`. `deploy.sh` publishes the target commit as a short
non-sensitive build ID and verifies it after switching. See [deploy/README.md](deploy/README.md)
and [docs/demo-day-runbook.md](docs/demo-day-runbook.md).

Demo flow: **Flips → Top Flip + chart → FarmAdvisor → Boots · putrefaction ES
(caster) → Coach**. No Settings page or automated trade action is needed.

## Security boundary

- Authentication is mandatory for product pages and APIs.
- The Coach is read-only, receives no product decryption key, and never exposes POESESSID.
- Only Caddy exposes ports 80/443; ports 3000/8000 stay private.
- No full production database or secret-bearing transcript belongs in a public artifact.
- Human review is mandatory before every trade or craft currency action.
