# Routes for hot items without a recipe (2026-12-28, game 1.0.1)

Czech version: [hot-item-routes.cs.md](hot-item-routes.cs.md)

Eleven items many level 95+ characters wear had no recipe. This file says where each new route comes from.

**Evidence levels.** *Shown* = a creator shows it (details in [crafts-1.0-routes.md](crafts-1.0-routes.md) or the linked page). *Derived* = put together from item texts and the rules in [poe2-crafting-knowledge.md](poe2-crafting-knowledge.md). *Worn* = finished rare items in the 1.0 character sample that carry the same crafted (and, where named, desecrated) modifiers. A worn item proves the end state can exist, not that it was made in this order.

| Recipe | Shown | Derived | Worn |
|---|---|---|---|
| `sword_2h_phys_attack_levels` | Arkk, 2026-12-21: Abrasion, Jawbone, Astrid's, Battle | junk suffix first, bone after Battle | 153 with both crafted modifiers |
| `crossbow_phys_attack_levels` | [PoExile](https://poexile.com/crafting/items/crossbows/): Abrasion, then Battle (its first method omits Astrid's, which the one-crafted-modifier rule needs) | order as on the sword | 33 with both crafted modifiers |
| `dagger_phys_haste` | [PoExile](https://poexile.com/crafting/items/one-hand-physical/): Haste as a fallback on one-hand weapons, no dagger route | whole order | 67 with crafted attack speed and a desecrated physical prefix |
| `staff_spell_transcendent` | anime princess, 2026-12-16, and [exilesbase](https://exilesbase.com/blog/poe2-caster-crafting-1-0) | alloy before the other suffixes, with the omen | 256 with both crafted modifiers |
| `sceptre_minion_allies_spirit` | MinionCasualMaster, 2026-12-16 (essence and bone not named) | Greater Essence of Command, Ancient Jawbone | 223 with crafted ally damage and desecrated Spirit |
| `gloves_melee_plus2_life` | Arkk, 2026-12-17: same item from white bases | buying the magic pair, then Body | 98 with crafted Life and + Melee Skills |
| `amulet_melee_plus3_life` | none | whole route | 67 with crafted Life and + Melee Skills |
| `focus_spell_transcendent` | [PoExile](https://poexile.com/crafting/items/foci/): alloy on a +1 focus | Regal first, Rib for Energy Shield | 89 with crafted cast speed and desecrated Energy Shield |
| `ring_mana_cast_speed` | none | whole route | 82 with crafted rarity, Mana and cast speed |
| `armour_ar_life` | Arkk, 2026-12-15: same steps for resistances | aiming at Life and Armour | 32 with crafted % Armour, 11 of them with desecrated flat Armour |
| `boots_ar_ms35` | Arkk, 2026-12-14: Rib and Greater Exaltation | buying 35%, then Body | 59 with crafted Life and 35% movement speed |

## Rules the routes lean on

- A Greater Essence turns a magic item rare and keeps its modifiers.
- Omen of Dextral Crystallisation: "your next Alloy, Perfect or Corrupted Essence will remove only Suffix modifiers" (item text). With one junk suffix on the item, that suffix is what goes.
- One crafted modifier per item, a second only with Astrid's Creativity.
- One desecrated modifier per item. Omen of Light + Orb of Annulment removes it.

## Thresholds

Weapon DPS and Armour floors were computed from base values in the game data, lowest rolls, 20% quality (multiplicative, checked against worn items) and the runes the guide uses.

- Greatsword 81-190, 1.0 attacks: 155%, lowest flat roll, Perfect Iron Rune = about 541. Floor 500.
- Siege Crossbow 24-114, 1.55 attacks: about 499. Floor 480.
- Plate Piercer 24-50, 1.8 attacks, 23% attack speed, one Greater Iron Rune (one-handed weapons take one socket): 322+ with a 55%+ hybrid, 370+ with flat Physical, 268 without either. A Storm Dagger is at 346 already. Floor 320.
- Warlord Cuirass 496: about 1214 without a second Armour prefix, 1410+ with flat Armour, its hybrid or 33%+ of the Life hybrid. Abyssal Cuirass (570) is at about 1395 without one. Floor 1400.
- Vaal Greaves 268: about 379 without an Armour prefix, 540+ with one. Floor 500.
- Tasalian Focus 91: about 109 without an Energy Shield prefix, 133-210 with one depending on its tier; 38%+ or +34 is enough (Sacred Focus 81: 55%+ or +44). Floor 150.

## Open points

- No route has measured odds. Hit rates are guesses and say so in the app.
- Whether a suffix from the same modifier group (+ Melee or Projectile Skills, cast speed) blocks the essence or alloy even when the omen removes it first. The recipes avoid that case.
- Supply and price of the magic bases were not checked, above all the ring with Mana and cast speed.
- The sceptre stops before Perfect Essence of Command (aura magnitude). Four worn sceptres carry it next to crafted ally damage, so it is possible, but no source shows the step.
- The new trade stat texts were not resolved against the live trade catalog: `npm run craft:check-stats` needs `DATA_SOURCE_CONTACT`.
