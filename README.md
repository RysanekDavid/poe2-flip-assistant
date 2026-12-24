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
bell and Settings in the profile box; old `?tab=wealth`, `?tab=patches` links still land.

- **Home:** "what do you want to do today?" — one card per goal, each with today's top pick from
  the page it opens (hottest strategy, top ranked flip, best buy, top craft, net worth, newest
  patch), or a plain sentence saying why there is none.
- **Flips:** Currency Exchange flips — observed market history, risk-adjusted flip heuristics
  (Top Flips), alerts, manual position tracking, and the league-start panel. Item prices live in
  Trade › Prices; the rate converter sits in the header on every tab.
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
- **Alerts** (the header bell; its "All alerts & delivery" link opens the page): one feed for snipes (full item card, whisper, trade link), craft margins, spreads
  and league news, with per-type ticker / sound / desktop-popup / Discord routing.
- **Craft:** sixteen curated recipes with observed comparables, modelled EV, interactive steps,
  and manual attempt/P&L tracking. Each recipe shows its sources (creator, date, link), the patch
  it was verified on, a stale badge when newer patch notes or a RePoE refresh touch an item it
  uses, per-step legality (floors, rarity, ilvl gates, omen pairing), and a hit rate that shrinks
  logged attempts toward the curated estimate ((hits + 20·model) ÷ (n + 20), pooled from 2+
  players with no player over half the sample).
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

Top Flip is a heuristic, FarmAdvisor is basket heat rather than Div/hour, and Craft EV uses a
curated hit rate plus observed asks. Players must verify item state and prices in-game.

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
price history, sparks, valuations, price-book observations and craft-margin reports, and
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
