# Affixsmith vs. naše craft nástroje (zkrácená verze)

Stav k 2026-12-25. Jen veřejné stránky, nic se nestahovalo ani nespouštělo, nic se nepřebíralo.
O Affixsmithu píšeme, co tvrdí jeho dokumentace, screenshoty a zdrojáky; neotestováno. Podrobnosti,
`file:line` a zdroje: [affixsmith-comparison.md](affixsmith-comparison.md).

## Co to je

- Windows overlay pro PoE2, zdarma, bez účtu ([repo](https://github.com/ThirstyFishX/affixsmith),
  [web](https://thirstyfishx.github.io/affixsmith/)).
- **Licence:** kód MIT. Složka `data/` MIT není: obsahuje materiál z PoE2DB a je pod
  **CC BY-NC-SA 3.0** (zachovat uvedení, žádné komerční použití, úpravy sdílet pod stejnou licencí).
- **Instagram** `tf.affixsmith` je odkazovaný z README i z webu projektu. Na Instagram jsme nešli.
- **Data a šance:** RePoE-fork, váhy z PoE2DB, ceny z GGG Currency Exchange a poe2scout, listingy
  z nedokumentovaného trade vyhledávání. Šance jsou odhady; u jewelů, flasků, map apod. rovnoměrné.

## Hlavní postupy

1. **Nacenění:** Ctrl+G nad itemem, app zaškrtne důležité mody, jedno hledání, seznam listingů.
   Další zaškrtnutí jen přetřídí stažené (bez hledání). Listing se porovná s tvým po řádcích.
2. **Co z itemu může být:** Ctrl+Alt+C; jak asi vznikl, jaké mody ještě padnou (% a cena pokusu),
   metody podle cíle.
3. **Jak se tam dostat:** očíslované kroky, šance, cena, co dělat při neúspěchu.
4. **Úprava karty:** klik na mod = odebrat / nahradit / přerollovat hodnotu, klik na volný slot =
   přidat. Ukáže, zda to jde, kroky a průměrnou cenu; případně že začít znovu je levnější.
5. **Zkouška na kopii:** náhodný los jednotlivého kroku; skutečný item se nemění.
6. **Limity hledání:** 12 v zásobě, 1 za 15 s, max. 14 za 5 minut, po 150 za 6 hodin pomaleji.
   Nic nehledá samo.
7. **Je to povolené:** autor sám píše, že listingy v aplikaci nesplňují pravidlo GGG „jen
   dokumentovaná API“ a že GGG aplikaci neschválilo.

## Kde jsme pozadu a kde napřed

| Oblast | Stav |
|---|---|
| Nacenění rare | Pozadu: nemůžeme vybrat mody ani vidět listingy |
| Úprava vlastního itemu | Pozadu: planner staví jen od prázdného základu |
| Zkouška na kopii | Chybí |
| Rozpočet | Chybí u obou (u nich jsme žádný nenašli) |
| Plán kroků | Napřed: pásmo šancí, vzorec, stupeň ověření, okno itemu po kroku, pooly |

## Tři nápady (hráč s 80 Chaos, Lightning Arrow Deadeye)

1. **„Můj item, co teď?“** Vložíš luk, klikneš na mod nebo volný slot, uvidíš cestu a zda se vejde
   do rozpočtu. Etapa A (malá): kliknutí filtruje už spočítané legální tahy. Etapa B (velká):
   planner umí začít od vlastního itemu. Rizika: nepřečtené řádky musí plán zablokovat, šance
   zůstávají odhady. Rozsah 3–4 soubory (A), 8–10 (B).
2. **„Nevyjde levněji koupit?“** Zaškrtneš mody, jedno hledání, uvidíš srovnatelné listingy vedle
   svého itemu. Rizika: trade2 a POESESSID, limity; stahujeme jen 10 listingů, nesmí to vypadat jako
   celý trh; nabídka není prodej. Rozsah 6–8 souborů.
3. **„Suchý běh“ za tvoje peníze.** „Z 1 000 pokusů s 80 Chaos jich dokončí zhruba N, nejčastěji
   končíš na kroku 3“, plus jeden ruční los na kopii. Riziko: neznámé váhy, proto jen rozsah, ne
   jedno přesné číslo. Rozsah 5–6 souborů.

**Pořadí:** 1A, 3, 2, 1B (podle poměru hodnota/práce; čistě podle hodnoty je 1B první — náš úsudek).

## Co nedělat

- Neposílat do hry klávesy, nedělat overlay, nečíst obrazovku ani log.
- Nepřebírat jejich datové soubory (nekomerční, share-alike).
- Neukazovat jedno přesné procento tam, kde váhy nikdo nezná.
- Neoznačovat ručně psaný seznam jako „vysokou poptávku“.
- Neladit limit těsně pod bod zablokování.
- Pozn.: oni POESESSID odmítají úplně; my ho ukládáme šifrovaně. Nápad 2 jeho použití zvyšuje.
