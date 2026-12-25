# PoE2 1.0.x craftovací postupy, 2. část: XTheFarmerX a mezery (sebráno 25. 12. 2026)

Anglická (úplná) verze: [crafts-1.0-routes-2.md](crafts-1.0-routes-2.md). 1. část: [crafts-1.0-routes.md](crafts-1.0-routes.md).

Vše je z jednoho zdroje a neověřené druhým agentem. Nic z toho zatím nezařazovat do aplikace bez kontroly.

## Omezení při sběru

- `youtube-transcript-api` byla zablokovaná hned při prvním požadavku.
- Jedno pozdější načtení stránky videa (chtěl jsem popis a kapitoly) vrátilo i celé titulky. Jsou použité jen u postupu 18 a neopakoval jsem to. Pokud to bereš jako obcházení blokace, detail postupu 18 smaž.
- Mobalytics vrátil na stránce profilu 403, dál jsem z něj nic nenačítal (jen úryvky z vyhledávání).

## XTheFarmerX od 11. 12.

- **Amulet craft „free omen of light tech" existuje jako video:** [How To Craft Spirit +3 Amulets…](https://youtu.be/laE4-h21Fg4), 21. 12.
- **Rukavice +2 projectile (dva způsoby):** [video](https://youtu.be/nMAnCiIoKEo), jen kapitoly, postup chybí. Nejcennější nepřečtené video.
- Série Zero To Mirror Hideout Only (20. 12.) a build video Sunder Titan neobsahují gear craft.
- Shorts se nepodařilo projít.

### 18. +3 projectile amulet se Spiritem (úplný)

- **Základ:** amulet s +3 projectile a dvěma dobrými nebo volnými suffixy; ne fractured, ne corrupted, bez crafted a desecrated suffixu. Item level neuveden (podle dat je pro +3 potřeba 75).
- **Kroky:** tři prefixy (ideálně jeden mana) → Auric Gold na dva ostatní prefixy a reforge (vrátí se jako náhodné fractured) → Omen of Sinistral Necromancy + Preserved Collarbone → hledat Spirit.
- **Když nepadne:** Runic Alloy nebo Perfect Essence of Enhancement (mohou odstranit jen desecrated prefix) → znovu kost. Opakovat. Omen of Light není potřeba.
- **Nefunguje pro +4** (Breach quality zabere crafted slot).
- **Cena (21. 12.):** Auric Gold asi 1 2/3 div za kus, asi půl divu za pokus, v průměru asi 10 div na Spirit, celkem asi 35 div na amulet za 50 div. Ušetřený Omen of Light stál 17 div.
- **Štěstí:** podle autora 1 z 20-25 na Spirit při jednom odhalení (jeho váhy, naše data je nemají).

## Recepty v aplikaci z jeho videí před 1.0

| Recept | Náhrada pro 1.0 od něj |
|---|---|
| `amulet_giga_spirit` | ano (postup 18) |
| `amulet_fracture_plus3` | částečně (postup 18, jiná metoda) |
| `amulet_desecrated_beginner`, `bow_amanamu`, `quarterstaff_desecrate_crit`, `wand_alloy_crystallisation`, `boots_putrefaction`, `boots_putrefaction_ev`, `armour_putrefaction`, `ring_catalysing_exalt` | nenalezena |

## Nové postupy od jiných tvůrců

| # | Co | Tvůrce | Úplnost | Cena |
|---|---|---|---|---|
| 20 | dagger/one-hander, dvojí desecrate přes Sanguine Iron | KingPinUwU | úplný | pod 3 div za pokus, 3 z 8 dobré |
| 21 | fyzický dagger | Lolcohol | kroky | chybí |
| 22 | levný elementální 2H meč | 4Easy | kroky | materiál asi 10 chaos + základ 4 div |
| 23 | wand/staff | PaintMasterPoE | kroky | jen cena základu |
| 24 | focus | PaintMasterPoE | částečný | chybí |
| 25 | ignite crossbow | Redviles | částečný | chybí |
| 26 | levný flip beltů a amuletů | SaVeQ | úplný | asi 50 ex, prodej 2 div (první den ligy) |

**Na recept jsou připravené:** 18, 20, 26 (po ověření); 21-23 jako recept bez ceny.

## Co chybí

Spear (jen název videa od Opulent Exile), quarterstaff (nic vlastního), minion amulet (jen název videa od MinionCasualMaster), jewely (nic po vydání 1.0), quiver, ceny pro lightning ringy.

## Rozpory a co neumí planner

- Průvodce PaintMaster má v názvu „0.5", ale je označen jako aktualizovaný pro 1.0.
- Reforge magic itemů není plně potvrzený (postup 25).
- Planner neumí forgemarky a reforge, bloodmarky, ani alloye na zbraních a focusu. Smyčka z postupu 18 by po doplnění forgemarků měla být samostatná metoda.
