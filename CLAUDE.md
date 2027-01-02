# PoE2 Coach (formerly PoE2 Flip Assistant) — obsolete historical bootstrap spec

> **STOP — read [`AGENTS.md`](AGENTS.md) first.** It is the current contract for agents: stack,
> commands (including every CI test), architecture map, conventions, deploy notes and the KB claim
> policy. The material below is an early bootstrap transcript kept only as history. It is not an
> implementation contract and contains obsolete units, architecture, endpoints and security
> assumptions. After `AGENTS.md`, follow the root `README.md`, `deploy/README.md`,
> `docs/kb/README.md` and the current code/tests. In particular: `primaryValue` is Divine per item
> and must not be inverted; authentication is mandatory; POESESSID is per-user encrypted data; no
> automated trade action is supported.

## Stav projektu

Přestavba craft enginu (návrh schválen 2026-12-29, leží mimo repo v `Documents\poe2-craft-research`).
Kde se níže píše o EV, rozpočtu, planneru nebo craft alertech, platí M0:

- **M0** (větev `fix/craft-prices-and-bases`): špatná čísla v Craftu jsou vypnutá. Recepty jsou jen návody
  (bez EV a marže; šance zůstaly v textu jen tam, kde mají uvedený zdroj nebo plynou přímo z pravidel), dva
  špatné recepty zmizely z výpisu, scan a alerty `CRAFT_MARGIN` skončily, Planner nahradilo oznámení
  o přestavbě, Coach nemá `get_craft_margins` a z knowledge base nenačítá ceny a zisky od tvůrců
  (řádky „Economics“, „Creator claims“ a sekci „Recipe candidates“).
- Po M0 zmizely z výpisu ještě tři recepty na luk (`bow_abrasion_desecrated_prefix`,
  `bow_seeking_desecrated_prefix`, 2026-12-30 i `bow_amanamu`): craftnutý slot dávaly na flat phys nebo crit místo na +2 Attack
  Skills, které má většina nošených luků.
- **M1** (PR #164, planner zapnutý 2026-12-30): nový craft
  engine na fyzickém a elementálním luku a obrazovka Craft → „Craft plan“.
  - Co v tom je: engine počítá plán (forgemarky, desecrate, essence, omeny, runy, skutečné ceny, čas hráče) a píše
    ho do JSON dokumentu (`npm run craft:plan-bow`, `craft:plan-goal`). Obrazovka dokumenty jen čte
    ze `src/data/poe2/craft/plans/`: výběr luku (na prodej / pro sebe; %phys 135+, 155+, elementální), herní okno itemu,
    peníze a čas (i dohromady podle ceny hodiny), mez, od které se vyplatí craftit místo koupit, levnější ale
    pomalejší start, procházení craftu po krocích (i vzácné situace a hledání podle modů), seznam surovin.
  - **Planner je v produkci zapnutý.** Majitel 2026-12-30 potvrdil, že tabulku šancí od Krakenbula (Prohibited
    Library) smíme použít. Plány jdou s appkou (`npm run craft:publish-plans -- --from <složka>`, bez interních
    poznámek enginu), stránka uvádí autora s odkazem. Samotná tabulka vah se do repa nedává.
  - Ceny v plánech rychle stárnou (limit 6 h suroviny, 24 h luky), stránka na to upozorní. Obnova je ruční: změřit
    ceny, přepočítat (až 6 GB paměti na plán), publikovat. Další krok: přepočet automaticky.
  - **Šance jsou ověřené jen částečně:** komunitní tabulka pro patch 0.4; se zaznamenanými crafty sedí jen
    vzácnost nejvyššího % phys tieru, ostatní mody luku jsou neprokázané. Stránka to říká.
  - Ceny jsou požadované ceny prodejců, ne uskutečněné prodeje; DPS u elementálního luku elementární damage
    nepočítá.
  - Testy: `npm run test:craft-plan-page`; `CRAFT_PLANS_CHECK_DIR=<složka>` navíc projde skutečné plány (každý
    krok jde najít podle modů, žádné dva výsledky nevypadají stejně a nevedou jinam, žádná řádka neodporuje
    předmětům dokumentu). CI je nemá.
  - Otevřené: kolik socketů má luk a jestli ho mají kupované báze (v knowledge base jen to, že Artificer's Orb
    jeden přidá); jestli se Omen of Abyssal Echoes spotřebuje i bez rerollu (test ve hře); herní věty na stránce
    jsou ověřené, plány zatím nikdo nezkusil ve hře; limit na soubor plánu je 8 MB a největší plán má 5,1 MB.
  - Srovnání s rozhodnutími expertů laťku nesplnilo a to skóre navíc nepozná správné šance od špatných; nehonit ho.
  - Výsledky craftů od hráčů se zatím nesbírají (rozhodnutí majitele 2026-12-30).
  - Další předměty (M2) až po vyjádření majitele k M1.
- **Přehlednost appky** (PR #165): srozumitelnější názvy a první kroky v Price check, Flips, Farm, Craft a Stash,
  rozložení na mobilu. Otevřené: cíle ve Flips u levných itemů často nejdou zadat, protože burza bere jen poměry N:1.
- **Economy jako vlastní tab** (větev `feat/economy-tab`, 2027-01-02; rozhodnutí ownera, ruší „struktura tabů zůstává“):
  ceny už nejsou schované pod Trade, ale hned vedle Home (`?tab=economy`, staré odkazy se přesměrují). Trade se otevírá
  na Opportunities, Price check je až druhý. Podzáložky a kategorie vypadají jako tlačítka, ne jako popisky.
- **Revize UX a ekonomiky** (PR #170, 2026-12-31; rozbor v `docs/research/ux-review-2026-12-31.cs.md`):
  - Prices se otevírá na přehledu trhu (kurzy, co roste/klesá, nejobchodovanější, kategorie), Home má jeho zkrácenou
    verzi (`GET /api/market/overview`). Změna za 24 h je z našich snapshotů (24–30 h staré čtení), objem je v Divine za hodinu.
  - Mini grafy začínají nulou před 7 dny (`src/lib/trendLine.ts`), poe.ninja ten bod neposílá.
  - Flips ukazují jen flipy změřené na burze; targety až po „Show targets“ nebo při hledání. „Watch the best 2 per
    category“ přidá jen doporučené flipy.
  - Hlavička je o třetinu nižší; původ cen a „draft“ jsou pod „i“, žlutý štítek jen u nejistého nebo starého údaje.
  - Recepty mají v řádku tři nejdražší suroviny (cena za kus). Celkový součet chybí záměrně: závisí na počtu pokusů.
  - Zbývá: bossové, currency primer a atlas checklist jsou ověřené pro 0.5.5, hra je na 1.0.1.
- Na později: smazat nepoužívané výpočty (`craftMargin`, `craftValuation`, planner core a jejich testy).
- Na M1: z `GET /api/craft/attempts` smazat `hitRates: {}` (je tam jen jedno vydání kvůli otevřeným kartám).

**Přehlednost pro nováčka** (větev `feat/ux-clarity`): jen texty, popisky a prázdné stavy, žádná změna cen ani výpočtů.
Kroky „jak vložit item“ a ukázka v Price check, jedno jméno pro jeden seznam ve Flips, tabulky na mobilu
neposouvají celou stránku, karty strategií bez „draft“, bossové „profit / common drops / rare drops“,
Craft „Paste item“ se jmenuje „Craft moves“, Stash bez připojení ukazuje kroky.
Čísla u flipů tvrdí jen to, co platí (`src/lib/flipWording.ts`): neznámý zlatý poplatek itemu se přizná, hodina se
počítá až od `CX_EDGE_THRESHOLD_PCT`, řádky bez dat z burzy jsou „target“ (přednastavený odstup od ceny), ne odhad. Ceny jsou za kus a dávají zobrazené %; burza ale bere jen
celé poměry (N:1, viz `cxMarketModel.ts`), takže u levných itemů se target často nedá zadat a stránka to řekne.
Věty o POESESSID jsou na jednom místě (`src/lib/poesessidWording.ts`).

- Na později: tabulky bossů jsou z 0.5.5, hra je na 1.0.1; hlavička zabírá na mobilu asi 280 px; Coach prompt
  ještě říká „Top Flips“; Opportunities a Sell vypisují surové chyby zdrojů;
  targety stojí v All flips (podle Score i Edge) nad skutečnými, ale nezařazenými flipy a tlačítko
  „Watch the best 2 per category“ je přidává do watchlistu; targety by se měly počítat rovnou z poměrů, které burza bere.

Rozpracované:

- **Craft rework (schváleno 2026-12-19)** — herní okno itemu, ekonomika na pokus, výběr podle
  rozpočtu; plán a milníky M1–M5 v `docs/plans/craft-item-window.md`.
  - M1a (oprava „—“ bez důvodu ve scanneru receptů): PR `fix/craft-pricing-scanner`.
  - M1b (data 1.0.0): PR `feat/craft-data-1.0` (mergovat po M1a). Katalog RePoE 1.0.0.5.3, 7 receptů
    odstraněno (zbývá 35; čísla v receptech hlídá `testCraftNumbers.ts`), všechny zbývající se ukazují jako „neověřené od 1.0.0“
    (`patchVerified` se nezvedal).
  - M2 (herní okno itemu + `preview` všech 35 receptů): PR #152 `feat/item-window-m2`. Sdílené okno
    `src/components/ui/item/`, data `src/core/craftPreview/` (modId z craft katalogu, hlídá
    `testCraftPreview.ts`; po změně RePoE/entit spustit `npm run build:preview-data`).
    Review a fact-check previews zapracované (2026-12-24).
  - Obrázky itemů jsou v appce (`public/item-art`, PR #168): báze i celý katalog, vzdálený
    obrázek je jen záloha. Nové stáhne `npm run sync:item-art`. Otevřené body
    v `docs/plans/craft-item-window.md`.
  - Ikony z poe.ninja: nová liga je posílá z `assets.poe.ninja` (CSP je blokuje); `marketIconUrl`
    (`src/core/entities/iconUrl.ts`) je hned při načtení převádí na adresu z katalogu, tedy na náš soubor.
  - Průvodce receptem: opravný krok (`afterMiss` v preview) se po úspěchu přeskočí, po neúspěchu na něj
    vede tlačítko (`stepRoute` v `recipeStates.ts`). Krok „když to nevyšlo“ v receptu vždy označ `afterMiss`.
  - Deadeye recepty (PR `feat/deadeye-recipes`, 36 receptů): luk + amulet se Spirit smyčkou (nahrazuje
    `amulet_giga_spirit`), rukavice +2 přepsány; ring/quiver vynechány (bez základu pro hit rate / neověřené).
    Po review: rukavice jsou `unknown-cost` (počet Chaosů nikdo neuvádí; bez EV a alertů), flaky 403
    test opraven. Na později: UI neukazuje „at least“ u součtu materiálů (jen v chybové hlášce karty);
    `docs/kb/manifest.json` bude v konfliktu s `feat/craft-tiers-owned-item` (PR #157).

- **Craft podle zisku, rychlosti prodeje a poptávky (schváleno 2026-12-25)** — plán D1–D4 v
  `docs/plans/craft-demand.md`.
  - D1 (= M3 + M4 craft reworku, výběr podle rozpočtu + vlastní ceny): PR `feat/craft-budget-tiers`, spojené
    s cenovými úrovněmi a „Mám tenhle item“ (nahrazuje PR #156 a #157). Jeden rozpočet pro celý Craft tab.
    EV, pořadí i brána se počítají s dnešními cenami materiálů (`src/core/craftReprice.ts`).
  - Další: D2 rychlost prodeje (rozšířit `src/core/snipeOutcomes` na hotové itemy; mění i ranking v Coachi).
  - D3 + D4 (hot itemy, 2026-12-28): PR `feat/build-demand`, obsahuje PR #159 i #158. Data dodal owner
    (10 868 postav, level 95+). `npm run craft:demand -- "<složka>" "<liga>"` z nich udělá anonymní
    `src/data/poe2/builds/craft-demand.json`; spustit po každé změně result legu (hlídá `testCraftDemand.ts`).
  - **Rozhodnuto 2026-12-28:** v UI žádná procenta, jen „hot“ pro třídu a výběr třídy; hlavní je craft recept.
    Hot = aspoň 15 % postav ascendancy nosí ten druh itemu (`HOT_SHARE`).
  - 11 receptů pro hot itemy, které recept neměly (celkem 47); důkazy v `docs/research/hot-item-routes.cs.md`.
  - Na později: ověřit názvy statů (`npm run craft:check-stats`, potřebuje `DATA_SOURCE_CONTACT`), Coach
    zatím hot třídy nezná, `crossbow_sovereign_ballista` a `spear_bleed_abrasion_necro` nikdo nenosí.

- **Data 1.0.1 + Patches tab funguje sám** (PR `feat/craft-data-1.0.1`): snapshot RePoE 1.0.1.2.2 a všechny
  odvozené artefakty; poller job `game-data` hlídá novou verzi dat, spočítá „co se změnilo v itemech“,
  ukáže to v Patch notes a pošle jeden alert; owner může vložit text oficiálních notes (Add patch notes).
  Seed 1.0.0 → 1.0.1 je v `src/data/poe2/updates/seed.json`.
- **Patch notes viditelné** (PR `fix/patches-visible`): text verzí včetně hotfixů čte poller job
  `patch-mirror` z poe2db.tw (CC BY-NC-SA, na kartě odkaz), Patch notes = jedna karta na verzi.
  Vložený text ownera má přednost. Proti živému poe2db klient v repu zatím neběžel (bez kontaktu);
  po deployi zkontrolovat System › „Patch notes (poe2db)“.

- **Kvalita planneru + zbraně a armour** (PR #154 `fix/planner-quality`, obsahuje i PR #140): oprava řetězů
  Annulmentů (poslední mod smí dodat desecration), jeden pokus o desecration na bázi, rolování bílých bází
  místo oprav, planner umí 23 tříd zbraní, off-handů a armour (třídy v `src/lib/tools/plannerClasses.ts`,
  eseje v `essenceOutcomesGear.ts`). `craft:eval`: 2 z 2 počítaných; 13 položek je `outdated` (postup v 1.0.0
  nejde), 5 jewelů má zrušené mody. Není to zlepšení z 2/14 na 2/2 — benchmark se zmenšil.

- **Planner plánuje jako craftič** (PR `feat/planner-pro-routes`, na `feat/build-demand`): sám kupuje magic
  báze s jedním nebo dvěma chtěnými mody a při nepovedeném kroku bere další (`purchaseRank.ts`; plán ukáže
  předpokládanou cenu báze `assumedDiv`; zadaná cena patří jen té bázi, u které ji hráč napsal; magic báze
  jen do 5 modů kvůli limitu 4 s), druhý crafted mod přes Artificer's Orb + Astrid's
  Creativity (`second-crafted-slot`), alloye na zbraně, off-handy a armour (`alloyOutcomesGear.ts`), Essence
  of Horror. `npm run test:tools:planner-recipes` hlídá, že planner umí naplánovat hotový item každého receptu.
  Swift Alloy na opasek v 1.0 neexistuje (opraveno i v Coachovi a KB).

Na později (planner):

- Benchmark potřebuje nové creator crafty z 1.0.x (hlavně jewely a zbraně); teď počítá jen 2 položky.
- Zákaz Omen of Greater Exaltation, Greater Chaos a Perfect Chaos platí dál; pokus ukázal, že zrušení skoro
  nic nepřinese (rozhodnutí vlastníka).
- Astrid's Creativity planner nabízí jen třídám z textu Artificer's Orb (ne sceptry, quivery, šperky).
- Zbraně a armour: žádné runy kromě Astrid's. Art bází je v `public/item-art` (mimo bundle).
- Neověřeno: cena bílé báze pro řazení (0,02 div) a limit 400 bází jsou náš odhad; váhy modů bereme jako
  stejné; Lich omeny na quiverech; rozdělení Greater Enhancement podle typu obrany.

Známé problémy (1.0.1):

- Vložené notes i pointer vlákno čekají na `patch:review`; dokud neproběhne, Coach hlásí
  `recommendations_ready = false`.
- Vložené notes se v seznamu řadí nad všechna fórová vlákna (mezi sebou podle data vydání); kdyby GGG
  zase začalo psát notes na fórum, je potřeba řazení sjednotit podle času.
- Follow-up: watcher potvrzuje druhým čtením jen prázdný diff; částečně zastaralý export (CDN) by se
  zapsal. Řešení: porovnat hash diffu ze dvou kontrol s odstupem aspoň 15 min. „Used by“ nevidí
  rukavice +2 Projectile Skills (mod jen na `marksman` tagu).
- Neověřeno: jestli Crystallisation omeny fungují s Essence of the Sanguar a Bloodbound Essence
  (nejsou v `CORRUPTED_ESSENCE_IDS`).
- `official_patch_thread_id` / `_published_at` v `patch-coverage.json` pořád patří 0.5.5b.
- `.env.example` / `deploy/.env.production.example` neobsahují `GAME_DATA_*` (deny rule pro agenty;
  výchozí hodnoty fungují bez nich).

Známé problémy (1.0.0):

- Planner a craft moves mají fracture pravidla 1.0.0 (PR `fix/craft-planner-fracture`, po M1b).
  Creator routes v `src/data/poe2/craft/routes/` a golden sady jsou dál 0.5.x (blocker), slouží jen
  k vyhodnocení.
- `patch-coverage.json` je na 1.0.0, ale patch notes 1.0.0 neprošly `patch:review`; kalibrace
  receptů proto nemá datum, od kterého staré pokusy vyřadit, dokud se 0.5.5b patch nenačte z DB.
  `official_patch_thread_id` / `_published_at` pořád patří 0.5.5b — opravit dřív, než se některý
  recept posune na `patchVerified` 1.0.0.
- Trade2 static 2026-12-19 neobsahoval žádné lineage gemy; 76 řádků přeneseno z minulého katalogu
  (`sync:entities -- --carry lineage_gem`). Ověřit, zda jsou na Currency Exchange.
- Coach parser: mody, které 1.0.0 vyřadila ze spawnu, už nerozpozná (staré itemy → „unmatched“).
- `snipeProfiles` `staff_spell_levels` hledá +5 spell levels, což na nových staffech nejde.

## Co to dělá

Real-time trading assistant pro PoE2 Currency Exchange (Ange). Sleduje ceny z poe.ninja,
počítá cross-pair spready, detekuje price spiky a alertuje kdy a za co kupovat/prodávat.

Uživatel má full atlas endgame, 10kk+ gold, hraje SC Runes of Aldur ligu.
Flip loop: kup item za Exalted → prodej za Chaos → konvertuj Chaos → Exalted → opakuj.

---

## Tech stack

- **Runtime**: Node.js 24 (LTS) s TypeScriptem
- **Frontend**: Next.js 15 + React (jednoduchý dashboard)
- **DB**: SQLite přes better-sqlite3 (price history, trade log, watchlist)
- **Styling**: Tailwind CSS
- **Notifikace**: node-notifier (OS desktop notif) + zvuk přes beep
- **Scheduler**: node-cron (polling každých 5 minut)
- **HTTP**: axios s rate limiterem

---

## Struktura projektu

```
poe2-flip-assistant/
├── src/
│   ├── api/
│   │   ├── ninjaClient.ts       # poe.ninja API client
│   │   ├── types.ts             # TypeScript typy
│   │   └── rateLimiter.ts       # Max 12 req / 5 min
│   ├── core/
│   │   ├── priceEngine.ts       # Chaos equiv výpočty
│   │   ├── spreadCalc.ts        # Cross-pair spread detection
│   │   ├── alertEngine.ts       # Alert threshold logika
│   │   └── trendDetector.ts     # 7d trend analýza
│   ├── db/
│   │   ├── database.ts          # SQLite init + migrate
│   │   ├── schema.sql           # Tabulky
│   │   └── queries.ts           # Typed queries
│   ├── scheduler/
│   │   └── poller.ts            # Cron job, fetch + process
│   ├── app/                     # Next.js app dir
│   │   ├── page.tsx             # Dashboard
│   │   ├── api/
│   │   │   ├── prices/route.ts  # GET aktuální ceny
│   │   │   ├── alerts/route.ts  # GET/POST alerty
│   │   │   └── trades/route.ts  # Trade log CRUD
│   │   └── layout.tsx
│   └── components/
│       ├── SpreadTable.tsx       # Tabulka spreadů
│       ├── PriceChart.tsx        # 7d chart (recharts)
│       ├── AlertFeed.tsx         # Live alert feed
│       ├── TradeLog.tsx          # Manuální trade log
│       └── WatchlistEditor.tsx   # Co sledovat
├── .env.local
├── package.json
├── tsconfig.json
└── CLAUDE.md                    # tento soubor
```

---

## poe.ninja API

### PoE2 Currency Exchange endpoint (undocumented, stable)

```
GET https://poe.ninja/poe2/api/economy/currencyexchange/overview
  ?leagueName=Runes of Aldur
  &overviewName=Currency
```

Response:
```json
{
  "lines": [
    {
      "id": "divine",
      "primaryValue": 1.0,
      "volumePrimaryValue": 1480
    },
    {
      "id": "exalted",
      "primaryValue": 0.000559,
      "volumePrimaryValue": 1920
    }
  ],
  "items": [
    { "id": "divine", "name": "Divine Orb", "icon": "..." },
    { "id": "exalted", "name": "Exalted Orb", "icon": "..." }
  ]
}
```

### Výpočet chaos equivalent

```typescript
// primaryValue >= 1 → přímá chaos hodnota
// primaryValue < 1 → items per chaos (invertuj!)
const chaosEquiv = (line: NinjaLine): number =>
  line.primaryValue >= 1
    ? line.primaryValue
    : 1 / line.primaryValue;
```

### Kategorie k fetchovat

```typescript
const CATEGORIES = [
  { overviewName: 'Currency',   endpoint: 'currencyexchange/overview' },
  { overviewName: 'Fragment',   endpoint: 'currencyexchange/overview' },
  { overviewName: 'Essence',    endpoint: 'overview' },
  { overviewName: 'Rune',       endpoint: 'overview' },
];
```

### Rate limit

Max **12 requestů / 5 minut**. Použij bottleneck nebo vlastní token bucket.
Cache responses na 1 hodinu (poe.ninja update frequency).

---

## Core logika

### 1. Cross-pair spread kalkulace

```typescript
interface SpreadResult {
  item: string;
  buyExalt: number;       // kolik Exaltů zaplatím
  sellChaos: number;      // kolik Chaos dostanu
  buyChaosEquiv: number;  // buy přepočtený na Chaos
  spreadChaos: number;    // sellChaos - buyChaosEquiv
  spreadPct: number;      // (spread / buyChaosEquiv) * 100
  profitable: boolean;    // spreadPct >= threshold
}

function calcCrossPairSpread(
  itemChaosValue: number,   // z poe.ninja (chaos equiv itemu)
  exaltChaosRate: number,   // kolik Chaos = 1 Exalt
  buyExaltDiscount: number, // 0.9 = kupuj 10% pod market
  sellChaosBonus: number    // 1.1 = prodávej 10% nad market
): SpreadResult
```

### 2. Trend detection

```typescript
interface TrendSignal {
  item: string;
  change7d: number;     // % změna za 7 dní
  change24h: number;    // % změna za 24h
  volumeRatio: number;  // current vol / avg vol (spike detection)
  signal: 'BUY' | 'SELL' | 'WATCH' | 'IGNORE';
  reason: string;
}

// BUY signal:  change7d > 50% AND change24h > 0 (trend pokračuje)
// SELL signal: change7d > 100% AND change24h < -5% (vrchol, začíná klesat)
// WATCH:       change7d > 30% (roste, sleduj)
// IGNORE:      change7d < 0 (padá)
```

### 3. Alert engine

```typescript
interface Alert {
  id: string;
  type: 'SPREAD' | 'SPIKE' | 'TREND_REVERSAL' | 'VOLUME';
  item: string;
  message: string;
  value: number;        // konkrétní číslo (spread %, change %)
  threshold: number;    // threshold který byl překročen
  timestamp: Date;
  seen: boolean;
}

// Thresholds (konfigurovatelné přes .env nebo UI):
const ALERT_THRESHOLDS = {
  spreadPct: 15,          // alert pokud spread >= 15%
  priceChange7d: 50,      // alert pokud 7d change >= 50%
  priceChange24h: 20,     // alert pokud 24h change >= 20%
  volumeSpike: 3.0,       // alert pokud volume >= 3x avg
  trendReversal: -10,     // alert pokud cena klesne >= 10% od maxima
};
```

---

## SQLite schema

```sql
-- Price snapshots (každý fetch)
CREATE TABLE price_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL,
  chaos_equiv REAL NOT NULL,
  volume INTEGER,
  fetched_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Watchlist (co sledovat)
CREATE TABLE watchlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT UNIQUE NOT NULL,
  item_name TEXT NOT NULL,
  category TEXT NOT NULL,
  buy_threshold_pct REAL DEFAULT 15,  -- min spread % pro buy alert
  sell_threshold_pct REAL DEFAULT 10, -- min spread % pro sell alert
  active INTEGER DEFAULT 1,
  added_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Alerts log
CREATE TABLE alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  item_id TEXT NOT NULL,
  message TEXT NOT NULL,
  value REAL,
  threshold REAL,
  seen INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Trade log (manuální záznamy)
CREATE TABLE trades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  side TEXT NOT NULL,            -- 'BUY' | 'SELL'
  currency TEXT NOT NULL,        -- 'CHAOS' | 'EXALT' | 'DIVINE'
  rate REAL NOT NULL,            -- kolik currency za 1 item
  quantity INTEGER NOT NULL,
  total_currency REAL NOT NULL,
  profit_chaos REAL,             -- null pokud to je BUY
  traded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  notes TEXT
);

-- Indexes
CREATE INDEX idx_snapshots_item_time ON price_snapshots(item_id, fetched_at DESC);
CREATE INDEX idx_alerts_seen ON alerts(seen, created_at DESC);
```

---

## Dashboard UI komponenty

### SpreadTable
- Zobrazuje všechny itemy z watchlistu
- Sloupce: Name | Buy (Exalt) | Sell (Chaos) | Spread % | Volume | Action
- Color coding: zelená >= 15%, žlutá 5-15%, červená < 5%
- "Add to Log" button pro rychlý trade záznam

### PriceChart (recharts LineChart)
- 7d price history pro vybraný item
- Dual axis: Chaos value (left) + Exalt value (right)
- Highlight spike body (červená zóna) a tvůj buy/sell (tečky)

### AlertFeed
- Real-time feed nových alertů (polling /api/alerts každých 30s)
- Badge s počtem unread alertů
- Desktop notification přes Web Notifications API

### TradeLog
- Tabulka všech tradů
- Running P&L počítaný automaticky
- Export do CSV

### WatchlistEditor
- Add/remove itemy
- Nastavit custom thresholds per item
- Bulk import ze screenshotů (text input)

---

## Scheduler (poller.ts)

```typescript
// Cron: každých 5 minut
cron.schedule('*/5 * * * *', async () => {
  for (const category of CATEGORIES) {
    const data = await ninjaClient.fetch(category);
    await db.upsertSnapshots(data);
    
    const watchlistItems = await db.getWatchlist();
    for (const item of watchlistItems) {
      const spread = spreadCalc.calculate(item, data);
      if (spread.profitable) {
        await alertEngine.fire('SPREAD', item, spread);
        notifier.notify({ title: 'PoE2 Flip Alert', message: item.name });
      }
      
      const trend = trendDetector.analyze(item, data);
      if (trend.signal === 'BUY' || trend.signal === 'SELL') {
        await alertEngine.fire('TREND', item, trend);
      }
    }
  }
});
```

---

## .env.local

```env
LEAGUE_NAME=Runes of Aldur
ALERT_SPREAD_PCT=15
ALERT_CHANGE_7D_PCT=50
ALERT_VOLUME_SPIKE=3.0
POLL_INTERVAL_MIN=5
DB_PATH=./data/poe2flip.db
```

---

## Package.json scripts

```json
{
  "scripts": {
    "dev": "next dev & tsx watch src/scheduler/poller.ts",
    "build": "next build",
    "start": "next start & node dist/scheduler/poller.js",
    "db:migrate": "tsx src/db/migrate.ts",
    "db:seed": "tsx src/db/seed.ts"
  }
}
```

---

## Klíčové závislosti

```json
{
  "dependencies": {
    "next": "^15.0.0",
    "react": "^19.0.0",
    "better-sqlite3": "^9.0.0",
    "axios": "^1.7.0",
    "bottleneck": "^2.19.5",
    "node-cron": "^3.0.3",
    "node-notifier": "^10.0.1",
    "recharts": "^2.12.0",
    "date-fns": "^3.0.0",
    "zod": "^3.22.0"
  },
  "devDependencies": {
    "typescript": "^5.0.0",
    "@types/node": "^20.0.0",
    "@types/better-sqlite3": "^7.6.0",
    "tsx": "^4.0.0",
    "tailwindcss": "^3.4.0"
  }
}
```

---

## Implementační pořadí pro Claude Code

1. **Fáze 1 — Data layer**
   - [ ] `src/api/ninjaClient.ts` — fetch + rate limit
   - [ ] `src/db/schema.sql` + `database.ts` — SQLite setup
   - [ ] `src/core/priceEngine.ts` — chaos equiv výpočty
   - [ ] `src/scheduler/poller.ts` — cron job

2. **Fáze 2 — Core logika**
   - [ ] `src/core/spreadCalc.ts` — cross-pair spreads
   - [ ] `src/core/trendDetector.ts` — 7d trend analýza
   - [ ] `src/core/alertEngine.ts` — thresholds + notif

3. **Fáze 3 — API routes**
   - [ ] `/api/prices` — snapshot data
   - [ ] `/api/alerts` — alert feed
   - [ ] `/api/trades` — trade log CRUD
   - [ ] `/api/watchlist` — watchlist management

4. **Fáze 4 — Dashboard UI**
   - [ ] `SpreadTable` — hlavní view
   - [ ] `AlertFeed` — live alerts
   - [ ] `TradeLog` — manuální záznamy
   - [ ] `PriceChart` — historical chart
   - [ ] `WatchlistEditor` — nastavení

---

## Současný kontext (z konverzace)

**Aktuální flip:** Kulemak's Invitation
- BUY: 170 Exalt (= 7.39 Chaos @ 23 Exalt/Chaos)
- SELL: 9 Chaos
- Spread: +22%

**Aktuální kurzy (Jun 20, 2026):**
- 1 Divine = 10 Chaos
- 1 Exalt = 1/23 Chaos ≈ 0.043 Chaos
- 1 Divine = 229-231 Exalt

**Aktivní watchlist:**
- Kulemak's Invitation (spike +1040% za 7d)
- Greater Rune of Alacrity (+118% 7d)
- Ancient Crisis Fragment (+125% 7d)
- Masterwork Rune (+78% 7d, 1.1k vol/hod)

**Strategie:**
- Cross-pair: kup item za Exalt, prodej za Chaos, konvertuj zpět
- Swing: buy trending items, sell na vrcholu
- Standing orders přes Ange, ne instant trades

---

## Notes pro Claude Code

- Všechny price výpočty musí být in Chaos Orb jako base unit
- poe.ninja update frequency je ~1 hodina, pollovat každých 5 min je safe
- Rate limit: **12 req / 5 minut** — používej bottleneck s minTime: 25000ms
- League name je case-sensitive: "Runes of Aldur" (ne "runesofaldur")
- UI by mělo být dark theme (hráč má hru otevřenou vedle)
- Žádná autentizace nepotřeba, lokální tool
- Desktop notifikace jako primární alert (ne email/discord)

## Stav projektu

Rozpracované / otevřená rozhodnutí (patch notes):

- **Zdroj patch notes se přesunul (2026-12-08).** GGG od 1.0.0 publikuje PoE2 patch notes jen na
  `https://pathofexile2.com/community/patch-notes` (JS SPA, `robots.txt` zakazuje `/api/`, ToU 7(c)/7(f)
  zakazují boty bez písemného souhlasu). Neexistuje žádný vyhovující strojově čitelný feed, proto
  **tu stránku ani její `/api/` nescrapujeme**. Fórum 2212 drží už jen pointer post (1.0.0, vlákno
  4023062); parser ho rozpozná (`PatchPointerError`), uloží `official_patch.moved_url`, `body_valid`
  zůstane 0, sync nehlásí selhání a UI odkazuje na nový web.
- Pointer vlákno dál čeká na ruční review (`npm run patch:review`), dokud owner nepřečte 1.0.0 na novém
  webu; do té doby Coach hlásí `recommendations_ready = false` (poctivé: 1.0.0 mohlo změnit data).
- Text notes (1.0.0, 1.0.0b, 1.0.0c, 1.0.1 a další) dodává od `fix/patches-visible` poe2db
  (`src/sources/patchNotes/poe2db`); nové verze a hotfixy se hlásí jedním alertem, backfill ne.
  Každá taková karta čeká na `patch:review` (Coach gate beze změny).
- Owner-paste notes je hotový (tlačítko Add patch notes, jen owner). Změny item dat hlídá aplikace sama
  přes RePoE (`src/sources/gameData`).
- **Čeká na rozhodnutí ownera:** napsat GGG o feed/písemné povolení.
