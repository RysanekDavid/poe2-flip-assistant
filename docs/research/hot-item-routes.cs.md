# Postupy pro hot itemy bez receptu (2026-12-28, hra 1.0.1)

Anglická verze: [hot-item-routes.md](hot-item-routes.md)

Jedenáct itemů, které postavy na levelu 95+ hodně nosí, nemělo recept. Tady je, odkud který nový postup pochází.

**Druhy důkazů.** *Ukázáno* = ukazuje to tvůrce (podrobnosti v [crafts-1.0-routes.cs.md](crafts-1.0-routes.cs.md) nebo na odkazu). *Odvozeno* = složeno z textů itemů a pravidel v [poe2-crafting-knowledge.md](poe2-crafting-knowledge.md). *Nošeno* = hotové rare itemy ze vzorku postav 1.0 se stejnými crafted (a kde je to uvedeno, i desecrated) mody. Nošený item dokazuje, že takový výsledek může existovat, ne že vznikl v tomhle pořadí.

| Recept | Ukázáno | Odvozeno | Nošeno |
|---|---|---|---|
| `sword_2h_phys_attack_levels` | Arkk, 2026-12-21: Abrasion, Jawbone, Astrid's, Battle | nejdřív junk suffix, kost až po Battle | 153 s oběma crafted mody |
| `crossbow_phys_attack_levels` | [PoExile](https://poexile.com/crafting/items/crossbows/): Abrasion, pak Battle (první metoda vynechává Astrid's, bez které to pravidlo jednoho crafted modu nedovolí) | pořadí jako u meče | 33 s oběma crafted mody |
| `dagger_phys_haste` | [PoExile](https://poexile.com/crafting/items/one-hand-physical/): Haste jako záloha u jednoručních zbraní, žádný postup na dýku | celé pořadí | 67 s crafted attack speed a desecrated physical prefixem |
| `staff_spell_transcendent` | anime princess, 2026-12-16, a [exilesbase](https://exilesbase.com/blog/poe2-caster-crafting-1-0) | alloy před ostatními suffixy, s omenem | 256 s oběma crafted mody |
| `sceptre_minion_allies_spirit` | MinionCasualMaster, 2026-12-16 (essence a kost nejmenuje) | Greater Essence of Command, Ancient Jawbone | 223 s crafted ally damage a desecrated Spiritem |
| `gloves_melee_plus2_life` | Arkk, 2026-12-17: stejný item z bílých základů | koupit magic dvojici, pak Body | 98 s crafted Life a + Melee Skills |
| `amulet_melee_plus3_life` | nikdo | celý postup | 67 s crafted Life a + Melee Skills |
| `focus_spell_transcendent` | [PoExile](https://poexile.com/crafting/items/foci/): alloy na +1 focusu | nejdřív Regal, Rib na Energy Shield | 89 s crafted cast speed a desecrated Energy Shieldem |
| `ring_mana_cast_speed` | nikdo | celý postup | 82 s crafted rarity, manou a cast speed |
| `armour_ar_life` | Arkk, 2026-12-15: stejné kroky na rezistence | cílit na Life a Armour | 32 s crafted % Armour, z toho 11 s desecrated flat Armour |
| `boots_ar_ms35` | Arkk, 2026-12-14: Rib a Greater Exaltation | koupit 35 %, pak Body | 59 s crafted Life a 35% movement speed |

## Pravidla, na kterých postupy stojí

- Greater Essence udělá z magic itemu rare a nechá mu jeho mody.
- Omen of Dextral Crystallisation: „your next Alloy, Perfect or Corrupted Essence will remove only Suffix modifiers“ (text itemu). Když je na itemu jen jeden junk suffix, zmizí právě ten.
- Jeden crafted mod na item, druhý jen s Astrid's Creativity.
- Jeden desecrated mod na item. Odstraní ho Omen of Light + Orb of Annulment.

## Hranice

Hranice DPS a Armour jsou spočítané ze základních hodnot v herních datech, nejnižších rollů, 20% quality (násobí se, ověřeno na nošených itemech) a run, které návod používá.

- Greatsword 81-190, 1,0 útoku: 155 %, nejnižší flat, Perfect Iron Rune = asi 541. Hranice 500.
- Siege Crossbow 24-114, 1,55 útoku: asi 499. Hranice 480.
- Plate Piercer 24-50, 1,8 útoku, 23% attack speed, jedna Greater Iron Rune (jednoruční zbraň má jeden socket): 322+ s hybridem od 55 %, 370+ s flat Physical, 268 bez obojího. Storm Dagger má 346 už tak. Hranice 320.
- Warlord Cuirass 496: asi 1214 bez druhého Armour prefixu, 1410+ s flat Armour, jeho hybridem nebo Life hybridem od 33 %. Abyssal Cuirass (570) má bez něj asi 1395. Hranice 1400.
- Vaal Greaves 268: asi 379 bez Armour prefixu, 540+ s ním. Hranice 500.
- Tasalian Focus 91: asi 109 bez Energy Shield prefixu, s ním 133-210 podle tieru; stačí 38 %+ nebo +34 (Sacred Focus 81: 55 %+ nebo +44). Hranice 150.

## Otevřené body

- Žádný postup nemá změřené šance. Hit rate jsou odhady a appka to říká.
- Jestli suffix ze stejné skupiny modů (+ Melee nebo Projectile Skills, cast speed) blokuje essence nebo alloy, i když ho omen nejdřív odstraní. Recepty se tomu vyhýbají.
- Nabídka a cena magic základů není ověřená, hlavně u prstenu s manou a cast speed.
- Sceptre končí před Perfect Essence of Command (aura magnitude). Čtyři nošené sceptry ji mají vedle crafted ally damage, takže to jde, ale žádný zdroj ten krok neukazuje.
- Názvy nových statů nejsou ověřené proti živému trade katalogu: `npm run craft:check-stats` potřebuje `DATA_SOURCE_CONTACT`.
