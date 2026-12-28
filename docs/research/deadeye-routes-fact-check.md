# Fact-check: Deadeye craft routes 1, 3, 5, 6, 18 (game data 1.0.1, 2026-12-25)

Independent second check of the routes in `crafts-1.0-routes.md` and `crafts-1.0-routes-2.md`.

**[C]** = committed 1.0.1 data, **[DB]** = poe2db, **[W]** = other guide, **[1]** = single-source or
inferred: the recipe must mark it.

## Shared rules

- An item takes one crafted mod and one desecrated mod. Desecrated mods cannot be fractured [C].
- A currency with a minimum modifier level cannot be used on an item below that item level [C].
  Perfect Transmutation and Augmentation need item level 70+, Perfect Regal and Exalted 50+.
- When modifiers are full, a bone also removes a random one [C]. That it comes from the side being
  added to is [1]: slot logic plus creator footage.
- Astrid's Creativity and Kolr's Hunt are socket-bound and can never be replaced [C keyword, DB]. The
  Astrid's text in `entities.json.gz` and knowledge file section 7 still say "can be replaced".

## Route 18, amulet +3 projectile with Spirit: FIX, then ship marked single-source

- **Auric Gold** [C]: replaces modifiers you choose; the reforge turns each mark into a random fractured
  mod of level 35+. Marks are unlimited, so two fractured mods are possible. An already fractured item
  cannot be marked: place both marks first, then reforge once.
- **Prefix returns as prefix:** no source says so. Fill all 3 suffixes before reforging, which leaves
  only prefix slots [1].
- **Mana as the third prefix:** optional; any kept prefix blocks its own group.
- **`omen-of-sinistral-necromancy` + `preserved-collarbone`:** replaces the only unfractured prefix [1].
- **Reset:** both sources add a prefix, so they must remove the desecrated one [1]; the next bone
  removes the crafted mod. `runic-alloy`: `AlloyMaximumRunicWardPercent1`, 6-10%.
  `perfect-essence-of-enhancement`: `EssenceGlobalDefences1`, 20-30%.
- **Spirit from a reveal:** `IncreasedSpirit4` 43-46 (level 46), `IncreasedSpirit5` 47-50 (level 54).
  Reveals can include base mods [DB, quoting the community wiki]. Preserved can also offer Spirit 30-42;
  `ancient-collarbone` (minimum 40) offers only 43-50. Fractured Spirit from Auric Gold is always 43+.
- **Base:** item level 75+ for `GlobalProjectileSkillGemLevel3`. Needs 3+3 slots: exclude Absent, Lament,
  Twisted, Portent, Distorted, Dusk, Gloam, Penumbra, Tenebrous. Stellar, Solar, Gold and Jade work.
- **Miss:** the amulet stays intact, with a filler desecrated prefix.
- **Single-source:** the full loop, the 1 in 20-25 odds and the costs. No second tester found.

## Route 1, physical bow: FIX

- **Bases** [C]: Warmonger (56-84), Guardian (53-88), Obliterator (49-91).
- **Prefix:** `LocalIncreasedPhysicalDamagePercent7`, 155-169%, level 75. Tier 1 (170-179%) needs 82.
  Item level 81 is for `GlobalProjectileSkillGemLevelWeapon5` (+4).
- **`greater-essence-of-abrasion`:** adds 16-24 to 28-42, a crafted prefix [DB].
- **Two suffixes** by omens: legal with two open suffix slots.
- **Perfect Exalted "1 in 9":** unproven, no weights. Accuracy and % elemental damage are both dead on a
  pure physical bow.
- **`astrids-creativity`:** required, because Abrasion already uses the crafted slot. The two-socket cap
  on bows rests on old guides [1].
- **`perfect-essence-of-battle`:** `EssenceAttackSkillLevel1H1`, +2, suffix, bows confirmed [DB]. Shares a
  mod group with +projectile levels: the bow cannot have both. With an open suffix it could remove a
  prefix: fill all suffixes or add `omen-of-dextral-crystallisation`.
- **`omen-of-the-liege` + `omen-of-dextral-necromancy` + `preserved-jawbone`:** guarantees one Amanamu
  modifier out of three suffixes: attack speed 12-18% (also for companions), pierce 40-60%, Spirit
  reservation efficiency 5-10%. A natural attack speed suffix blocks the Amanamu one (shared group).
- **Full suffixes:** the bone removes one; 1 in 3 to lose the +2 if the pick is uniform [1].
- **Retry:** Battle can remove the desecrated suffix or the third one. If it removes the third, finished.
- **`sanguine-iron`:** needs a reforge after it, works once per item, leaves a fractured mod.
- **+2 to level of all Attack Skills does help Lightning Arrow** [C]: Attack and Projectile types.

## Route 5, +2 projectile gloves: FIX (`gloves_projectile_plus2` already covers most of it)

- **`kolrs-hunt`:** unlocks 28 Marksman tiers [C, DB]. +2 is `MarksmanInfluenceProjectileSkills2`,
  suffix, level 65. Others: projectile damage 31-40%, additional projectile 51-66%, critical chance
  28-34%, all level 75.
- **"Item level 65 minimum" is wrong for these steps:** the Perfect orbs need 70. Use 75+.
- **Sockets:** one is enough. Two means an Exceptional base [1].
- **Fracture:** exactly 4 mods gives 1 in 4 (uniform pick assumed). Do it before the bone.
- **Whittling trap:** top attack speed (14-16%) is only level 60, so it is often the lowest mod.
- **`ancient-rib`:** no conflict with the fracture. Every Abyss-only glove mod is a suffix: leave a suffix
  open for those. An open prefix offers only base mods. Marksman mods in a reveal are unproven.
- **Miss:** `omen-of-light` + `annul` is correct. A failed fracture means a new base.
- **Bases:** Polished Bracers, Barbed Bracers, Secured Wraps, Vaal Wraps.

## Route 6, flat damage + resistance ring: FIX

- **Base:** magic ring, item level 75+, with `AddedLightningDamage9` (1-4 to 60-71).
- **The suffix must not be cold resistance:** `greater-essence-of-thawing` (31-35% cold) is refused on the
  same family. Fire gives four different resistances.
- **`omen-of-the-sovereign` + `omen-of-dextral-necromancy` + `preserved-collarbone`:** legal, removes
  nothing (1 prefix, 3 suffixes after). Target 13-17% lightning and chaos resistance, one of four Ulaman
  suffixes: likely, not guaranteed. Gnawed fails above item level 64.
- **Slams:** suffixes are full, so both land as prefixes. `uul-netols-catalyst`: flat physical is the only
  physical prefix, at best 12-19 to 22-32. `tuls-catalyst`: can also hit % cold damage; the creator got
  fire instead [W].
- **Unproven:** strength of the Catalysing bias. It consumes all quality: apply catalysts again at the end.
- **Miss:** keep if usable. Exclude Dusk, Gloam, Penumbra and Tenebrous Rings.
- **Single-source:** the whole route (one Bilibili video). Costs unknown.

## Route 3, quiver budget branch: UNPROVEN as a route, all steps legal

- **State path:** 2 mods, `perfect-regal-orb` 3, bone 4, `omen-of-greater-exaltation` +
  `perfect-exalted-orb` 6. "Until two good affixes" means a new quiver each time.
- **Greater Chaos "2/3 to brick":** correct for 3 mods with one bad, if the pick is uniform.
- **Tiers at item level 75:** bow damage 36-40% (41-45% needs 81), additional projectile 25-40% (41-60%
  needs 80), critical chance 35-38% (level 72), attack speed 14-16%, `GlobalProjectileSkillGemLevel1`
  +1 only. Elemental flat stops at its level 65 tier, physical reaches its level 75 tier.
- **Lich omens** say "Weapon or Jewellery": do not use them on a quiver.
- **Bases:** Volant, Primed, Visceral.
- **Missing:** an independent 1.0 source, cost and attempts.
