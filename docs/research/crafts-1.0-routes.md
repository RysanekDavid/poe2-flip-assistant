# PoE2 1.0.x craft routes from creators (collected 2026-12-25)

Czech version: [crafts-1.0-routes.cs.md](crafts-1.0-routes.cs.md).

## How to read

- Marks: **[s]** stated by the source, **[i]** inferred by us, **[m]** missing. Numbers without a mark in a route are [s].
- **T** = YouTube auto-caption (names and numbers can be garbled). **W** = written page. **X** = search excerpt only (site not fetched).
- "Data" = committed catalog 1.0.1.2.2 (`src/data/poe2/craft/craft-catalog.json.gz`) and `src/data/poe2/entities.json.gz`.
- Every route is **[single-source]** unless said otherwise. None is fact-checked by a second agent. Do not ship from this file without that.
- Completeness: **Full** (ordered steps, materials, cost), **Steps** (ordered steps, no usable cost), **Partial**.
- Transcripts stopped at the first YouTube IP block (11 read). Fubgun's mirror-bow video (2XCNx-nGk_o) was not read.

## A. Lightning Arrow Deadeye set

### 1. Budget physical bow (Full)
Fubgun, "How to Craft a High-DPS Physical Bow for 1.0 on a Budget", 2026-12-19, https://youtu.be/21Sd4V1YLns (T).
- **Base:** magic bow, item level 81 ("very important"), with 155%+ increased physical (tier 2), bought for 5 div. A 135% base is 1-2 div cheaper. Names are garbled; [exilesbase](https://exilesbase.com/blog/poe2-weapon-crafting-1-0) (W) renders them Warmonger (best, dearest), Guardian, Obliterator.
- **Target:** % and flat physical, attack skill levels, attack speed or +projectile.
- **Steps:**
  1. Greater Essence of Abrasion (0:55).
  2. Omen of Greater Exaltation + Omen of Dextral Exaltation + Greater Exalted Orb (two suffixes).
  3. With no good suffix: Perfect Exalted Orb on the last prefix. Only bad outcome is accuracy, about 1 in 9. Worth it while Perfect Exalt costs under 2 div.
  4. 2 Artificer's Orbs, Astrid's Creativity (costs about 20% physical, gives +2 attacks). Skip if +projectile already hit. Perfect Essence of Battle (+2 attack skills).
  5. Omen of the Liege + Omen of Dextral Necromancy + Jawbone (tier [m] in video, "Preserved" per exilesbase). Reveal is an Amanamu suffix; he took 18% attack speed.
  6. Greater Iron Rune + Masterwork Rune, Divine once. Optional Sanguine Iron on a dead mod.
- **Miss:** bone removed the +2: apply Perfect Essence of Battle again, then bone again (about 3 rounds). Bad prefix: Sanguine Iron over it.
- **Cost (2026-12-19):** about 9-10 div + 1, so 11-12 div total. Sanguine Iron 0.8-0.87 div.
- **Result:** 571 DPS; his estimate 40-45 div (a 540 DPS bow listed at 35).
- **Attempts:** one item. **Luck:** suffix slam, prefix exalt, bone removal.

### 2. Flat-element bow, written (Partial)
Fubgun, "Crafting guide for Lightning Arrow Deadeye", labelled 1.0, exact date [m], https://mobalytics.gg/poe-2/profile/fubgun/guides/crafting-guide-for-lightning-arrow-deadeye (X).
- **Base:** Obliterator or Warmonger, item level 75, high % physical.
- **Steps:** Greater Essence of Abrasion; Omen of Sinistral Necromancy + Jawbone (maybe Omen of Abyssal Echoes) for flat elemental, cold best; Omen of Greater Exaltation with Greater or Perfect Exalted for the last two.
- **Miss, cost, attempts:** [m]. **Luck:** reveal and both slams.
- **Note:** at item level 75 the bow cannot roll +4 projectile (needs 81 in our data).

### 3. Quiver, budget and expensive (Partial: no cost)
Same Fubgun guide (X). Item level 75.
- **Target:** flat or bow damage prefixes; +1 projectile, critical chance or attack speed suffixes.
- **Budget:** (Greater or Perfect) Transmutation + Augmentation until two good affixes; Perfect Regal (suffix ideal); a bad third affix: Greater Chaos ("2/3 to brick"); Omen of Dextral Necromancy + Jawbone (add Abyssal Echoes on a great item); good suffix: Omen of Greater Exaltation + Perfect Exalted.
- **Expensive:** tier 1 flat prefix, good suffixes, jawbone, fracture; then Essence of Hysteria + Omen of Sinistral Crystallisation (bow damage), Perfect Exalted on the last prefix, Echoes / Omen of Light on the last suffix.
- **Problems:** the excerpt speaks of "+2 levels" on a quiver; data caps quivers at **+1**. It fractures with a desecrated suffix in play; desecrated mods cannot be fractured in 1.0 (our knowledge file, [single-source]). Treat the expensive branch as unverified.
- **Cost, attempts:** [m].

### 4. +3 projectile amulet with Spirit (Partial: no cost)
Same Fubgun guide (X). Item level 80, or 82 for tier 1 resistance.
- **Steps:** buy or fracture +3 projectile; Annul to two mods (fracture + one); Chaos spam to tier 1-2 Spirit; Omen of Dextral Exaltation + Exalted; Omen of Dextral Crystallisation + Essence of Enhancement; Tul / Xoph / Esh catalysts to 20%.
- **Miss, cost, attempts:** [m]. **Luck:** fracture, Chaos spam.
- **Important:** projectile levels **cannot reach +4 with catalysts**. Arkk states only melee, spell and minion can ([video](https://youtu.be/AGDsQMWPFCo)); data agrees (the projectile level mod has no catalyst tag). Route 10's method with the fracture on +3 projectile is the fuller Spirit method [i].

### 5. +2 projectile gloves (Steps)
anime princess, "Don't Craft +2 Projectile Gloves Until You Watch This!", 2026-12-21, https://youtu.be/aeFtq-HEZyE (T); matching [written guide](https://mobalytics.gg/poe-2/guides/2-projectile-gloves-crafting-guide-spark-ice-shot-and-lightning-arrow) (X).
- **Base:** two-socket gloves (evasion or evasion/ES for bow), item level 65 minimum, 75+ for tier 1 rolls; not corrupted, not fractured.
- **Steps:**
  1. Socket **Kolr's Hunt first** (without it +2 projectile cannot roll; it cannot be removed).
  2. Perfect Transmutation, Perfect Augmentation, Perfect Regal, Exalted, then Chaos spam to +2 projectile.
  3. Fracturing Orb, 1 in 4 (or buy fractured).
  4. Chaos spam for attack speed, flat lightning or cold, projectile damage; Omen of Whittling.
  5. Greater / Perfect Exalted, optionally with exaltation omens; keep one slot open.
  6. Ancient Rib + Omen of Abyssal Echoes.
- **Miss:** Omen of Light + Annulment on the desecrated mod.
- **Cost:** [m] ("possibly thousands of Chaos Orbs"). **Attempts:** [m]. **Luck:** Chaos spam, fracture, reveal.
- Data: +2 is modifier level 65 and exists only through the rune, as the repo's recipe data already says.

### 6. Flat damage + resistance ring (Steps)
叛逃的黑武僧 (bilibili BV1Y4UTzmEGd, 2026-12-15) as worked up by [PoExile](https://poexile.com/crafting/methods/ring-four-resistances/) (W).
- **Base:** magic ring, item level 75, bought with a high added-damage prefix (lightning for this build [i]) and a resistance suffix.
- **Steps:** Greater Essence of Thawing; Omen of the Sovereign + Omen of Dextral Necromancy + Collarbone (PoExile lists Preserved; the creator did not say [m]); reveal lightning + chaos resistance; Uul-Netol catalyst + Omen of Catalysing Exaltation + Perfect Exalted; Tul catalyst, same again.
- **Miss, cost, attempts:** [m]. **Luck:** reveal, two slams.

**Cheaper variant (W):** P4wnyhof triple resistance ring, about 15 ex: magic ring about 3 ex, Greater Essence, Gnawed Collarbone, Exalted Orbs; similar rings listed 2-10 div ([ninthsky, 2026-12-18](https://ninthskygames.com/en/poe2/guides/poe2-1-0-easy-crafting-guide)).

### Does the Deadeye's swap bow want spell levels? Not found
No source read asks for "+ level of spell skills" for a lightning Deadeye. Fubgun ([exilesbase mirror](https://exilesbase.com/poe2/build/lightning-arrow-deadeye-8Gvu1Cwz0O), updated 2026-12-23) swaps to **The Flame of Hope**; Phoenix ([build](https://www.poebuilds.cc/poe2/build/pDeb3SeLtr8), 2026-12-15) and the other builds checked ask projectile levels only on the amulet. The swap set does hold some spells (for example Frost Bomb), but none of the sources scales their levels.

Reference end items (no crafting steps): Phoenix uses a Gemini Bow (+3 projectile, 160% physical, surpassing projectile), Primed Quiver (+1 projectile), Absent Amulet (+3 projectile); Fubgun uses an Obliterator, Volant Quiver (+1 projectile), Stellar Amulet (+3 projectile, +30 Spirit). Neither uses +2 projectile gloves in those snapshots.

## B. Other routes

### 7. +4 spell staff (Steps)
anime princess, 2026-12-16, https://youtu.be/Ro_Hyttxlrg (T) + [exilesbase](https://exilesbase.com/blog/poe2-caster-crafting-1-0) (W).
- **Base:** magic staff with +4 all spell skills (item level 78+ [i]).
- **Steps:** Perfect Augmentation if one mod; Greater Essence of Sorcery; Omen of Dextral Exaltation + Omen of Greater Exaltation + Perfect Exalted; 2 sockets + Astrid's Creativity; Transcendent Alloy; Preserved Jawbone (optional Echoes); optional Bloodvial then reforge (the written guide prefers Sanguine Iron); Desert Rune or Hedgewitch Assandra's Rune of Wisdom.
- **Miss:** [m]. **Cost:** total [m]. Prices 2026-12-24 (exilesbase): Transcendent Alloy 59.5 ex, Perfect Exalted 716 ex, Divine 292 ex. **Luck:** slam, alloy removal, reveal.

### 8. +5 cold staff with two fractures (Full, total cost not summed)
Lexyu, "Craft This Cheap Starter Staff For Casters!", 2026-12-16, https://youtu.be/GZzCBMEJWRY (T).
- **Base:** item level 80 (tier 1 extra damage), magic, +5 cold spells (3 div; +4 all spells about 5 div), tier 1 mana regeneration (+1 div).
- **Steps:** Greater Essence of Sorcery; Omen of Dextral Exaltation + Exalted; sockets + Astrid's; Omen of Dextral Crystallisation + Transcendent Alloy (won a 50/50); Divine (cast speed 39 to 44); Fracturing Orb (1.75 div); Ancient Jawbone (about 50 chaos); Perfect Exalted.
- **Miss:** Omen of Dextral Annulment (73 chaos) + Annulment + Perfect Exalted, 4 times here. Abyssal Echoes (2-2.75 div).
- **Result:** first staff, fractured +5 cold, listed at 44 div; second fractured mana regeneration. **Attempts:** 2 items. **Luck:** fracture 1 in 4, alloy 50/50.

### 9. +4 spell amulet (Full)
anime princess, 2026-12-18, https://youtu.be/xjriCSlfDe0 (T); [exilesbase](https://exilesbase.com/blog/poe2-caster-crafting-1-0) (W).
- **Base:** rare amulet, item level 75+, +3 spells, exactly 4 mods.
- **Steps:** Fracturing Orb (1 in 4, or buy fractured); Essence of the Breach; Annul one; Chaos spam to Spirit tier 2+ (about 200 on average); catalysts to 40% + Omen of Catalysing Exaltation + Omen of Dextral Exaltation + Omen of Greater Exaltation + Perfect Exalted; Collarbone (Preserved or Ancient) + Abyssal Echoes on a prefix; Sibilant catalysts for +4 (34% per exilesbase); anoint.
- **Miss:** failed fracture sells for about 1 div.
- **Cost:** 20-30 div with a first-try fracture. **Luck:** fracture, Spirit tier, slam.
- The caption says "Skittering" catalyst; that one boosts Speed, so Sibilant is correct.

### 10. +4 amulet with Spirit, expensive (Full)
Arkk, "How To Craft Endgame Amulet +4 Skills & 50 Spirit", 2026-12-23, https://youtu.be/AGDsQMWPFCo (T).
- **Base:** fractured +3 rare amulet, item level 81 (75 minimum). Melee, spell or minion only.
- **Materials:** 400-800 Chaos, 1 Ancient Collarbone, 1 Abyssal Echoes, 2 Perfect Exalted, 1 Omen of Sinistral Exaltation, 2-3 Omen of Catalysing Exaltation, catalysts: Reaver 32, Flesh 38, Esh 38 (names [i] from garbled captions).
- **Steps:** Annul to the fracture; Omen of Dextral Exaltation + Exalted (junk suffix); Omen of Dextral Crystallisation + Essence of the Breach; Exalted; Chaos spam to tier 1 Spirit; catalysts + Catalysing + Perfect Exalted (he got dead mana); lightning catalysts + Catalysing + Perfect Exalted; Ancient Collarbone on a suffix + Echoes; Reaver catalysts to +4 at 34%; instil.
- **His correction (28:34-31:06):** use the collarbone with Omen of Sinistral Necromancy on the third prefix instead, so it can be reset.
- **Cost:** about 60 div spent; listed 120-150 (comparable 86). **Luck:** Spirit tier, slams, reveal.

### 11. Two-handed sword +3 attack/melee (Full)
Arkk, 2026-12-21, https://youtu.be/-Z25r_cGWcA (T).
- **Base:** magic greatsword, tier 1 % physical (170%+), 30-35 div (cheaper bases 15-18).
- **Steps:** Greater Essence of Abrasion; Omen of Sinistral Necromancy + Ancient Jawbone + Echoes; 2 sockets + Astrid's; Omen of Dextral Crystallisation + Perfect Essence of Battle (+3); Omen of Greater Exaltation + Perfect Exalted; 20% quality, Greater Iron Rune, Masterwork Rune.
- **Miss:** Omen of Light + Annulment (reset kit about 20 div); Omen of Whittling + Greater Chaos; Omen of Dextral Annulment + Annulment + Perfect Exalted.
- **Cost:** 44 div without kits, 70 with (cheaper variant about 30 / 55); about 50 spent; sells 80-100.

### 12. +2 melee gloves, batch (Full)
Arkk, 2026-12-17, https://youtu.be/wRR2VZfZVQ0 (T).
- **Base:** about 45 bases, item level 75+, 1-2 chaos each; 45 Perfect Transmutation, some Perfect Augmentation.
- **Steps:** Greater Essence of Ruin (or a resistance essence); Omen of Sinistral Necromancy + Ancient Rib on the best, Preserved Rib on others; Omen of Greater Exaltation + Greater/Perfect Exalted; 1-2 Incurable Hide + reforge; sockets, quality.
- **Cost:** about 423 chaos / 12-13 div expected, 22-25 div actual including a bought +2 base (10-15 div). Sales estimate 40-50+.

### 13. ES body armour with Spirit and a granted skill (Full)
anime princess, 2026-12-19, https://youtu.be/RcVILpCdxKU (T); method credited to xshiroo.
- **Base:** magic ES body armour, item level 75+, with +Spirit (48 shown).
- **Steps:** Augmentation; Greater Essence of Enhancement; Omen of Greater + Dextral Exaltation + Greater Exalted; Bloodvial of Eldra on the worst suffix; reforge for "Grants Skill: Heart of Ice"; Ancient Rib + Echoes; 20% quality, 2 sockets, Iron runes.
- **Attempts:** 24 bases, 3 hits (1 Heart of Ice). **Cost:** vials 5 for 2 div, about 10 div for 24. Priced 82-140 div. **Luck:** very high (the reforge).

### 14. Armour chest, three resistances (Full, budget)
Arkk, 2026-12-15, https://youtu.be/2fcmiojRlR0 via [PoExile](https://poexile.com/crafting/methods/warlord-cuirass-three-resistances/) (W).
- **Base:** 15 normal Warlord Cuirass, item level 81.
- **Steps:** Perfect Transmutation + Augmentation; Greater Essence of Thawing on the 3 kept; Ancient Rib on the best, Preserved on two; reveal; Omen of Greater Exaltation + Perfect Exalted (Greater on others); 2 Incurable Hide + one reforge; Armourer's Scrap, Artificer's Orb.
- **Cost:** about 5 div (170 chaos) for all fifteen and materials, 2026-12-15. Priced 25 div, 120-130 with Spirit.

### 15. Armour boots; ES boots
- **Armour (Full):** Arkk, 2026-12-14, https://youtu.be/pmDSRsXJ4ao via [PoExile](https://poexile.com/crafting/methods/armour-boots-with-hysteria/). Exceptional 2-socket, item level 70-81 (0.25 div); Perfect Transmutation + Augmentation; Perfect Regal; Preserved Rib; Omen of Greater Exaltation + Greater Exalted (his mistake: filled the last prefix); Essence of Hysteria (removed a tier 1 armour prefix); 2 Incurable Hide + reforge. 4-5 div for two pairs; priced 10-15 div.
- **ES (Steps, no cost):** [Caimogu post via PoExile](https://poexile.com/news/2026-12-21-caimogu-energy-shield-boots), 2026-12-21. Sandsworn Sandals item level 82 exceptional; Perfect Transmutation + Augmentation; Perfect Regal; Omen of Sinistral Necromancy + Rib + Echoes; Exalted on the spare suffix; Omen of Dextral Crystallisation + Essence of Horror; Greater Exalted; 2 Greater Iron Runes, Masterwork Rune, Divine.

### 16. ES helmet for profit (Full)
Fre drik, 2026-12-15, https://youtu.be/UI5if6fxnIg via [PoExile](https://poexile.com/crafting/methods/energy-shield-helmets-for-profit/) (W).
- **Base:** magic ES helmet, item level 78+.
- **Steps:** Greater Essence of Opulence; Omen of Dextral Exaltation + Greater Exalted to 2 prefixes / 3 suffixes; Incurable Hide + reforge on a bad prefix; Ancient Rib; Echoes only on a great one.
- **Cost:** base 1-5 chaos, about 2 div per try (2026-12-15); "well over 100 div profit". Attempts [m].

### 17. +4 minion sceptre (Partial)
MinionCasualMaster, 2026-12-16, https://youtu.be/KhGQEpqxSK4 (T). +4 minion base 14 div; an essence step (name [m]); Omen of Greater + Dextral Exaltation + Greater Exalted; desecrate (bone [m]) + Echoes (3 div), Spirit 28; a forgemark for attribute requirement. 17-18 div spent, sells 20+.

## C. Checks against our data

### Contradictions
| Source claim | Our data / docs |
|---|---|
| Quiver with +2 projectile levels (route 3) | Quivers have one tier, +1 (level 5) |
| Fracture alongside a desecrated suffix (route 3) | Desecrated mods not fracturable (knowledge file, [single-source]) |
| Bow item level 75 is enough (route 2, exilesbase build page) | +4 projectile needs 81; % physical tier 1 needs 82 |
| "Skittering" catalyst for +4 spell (route 9 caption) | Skittering is Speed; Sibilant is Caster |
| Bow base names "Woe Bow", "War bow" (route 1 caption) | No "Woe Bow"; "Warbow" exists (+20% max quality) |

Confirmed by data: +2 attack skills from Perfect Essence of Battle on a bow and +3 on a two-handed sword; Essence of the Breach writes a fractured crafted prefix; Transcendent Alloy staff range 39-47% cast, 11-16% extra cold; Liege bow suffixes include Spirit reservation, pierce and attack speed; +2 melee gloves in the natural pool; 35% boots at item level 82.

### Unknown to our data or planner
All material names above exist in `entities.json.gz` except the Reforging Bench / Forgemaster's Bench (a mechanic, not an item). "Kamaki" in captions is Bloodvial of Komaki. The gaps are behaviour:
- **Forgemarks** (Scarlet / Incurable Hide, Crimson / Sanguine / Sovereign Iron, Auric Gold): entities only; no replacement outcomes, no planner method (grep of `src/core` found no support).
- **Bloodmarks** (Bloodvials): no outcomes; "Grants Skill: Heart of Ice" is not in the catalog.
- **Reforging** three items: no planner method.
- **Rune-unlocked mods** (Kolr's Hunt): known to the preview and recipe data, not to the planner or the catalog class pools.
- **Astrid's Creativity** (second crafted mod): no planner support found.
- **Weapon and armour alloys** (Transcendent): not in the planner; **Essence of Hysteria** deliberately excluded.

## D. What can be used

| # | (a) new recipe | (b) benchmark entry | Blocker for (b) |
|---|---|---|---|
| 1 bow | yes | **yes** (11-12 div) | counts of repeated bone/essence rounds approximate |
| 2 flat-element bow | no | no | excerpt only, no cost |
| 3 quiver | budget branch only | no | no cost, contradictions |
| 4 proj amulet | no | no | excerpt only, no cost |
| 5 proj gloves | yes (planner cannot solve it) | no | no cost or counts |
| 6 ring | yes | no | no cost |
| 7 +4 staff | yes, after alloy support | no | no cost |
| 8 cold staff | yes, after alloy support | weak | total not stated |
| 9 +4 amulet | yes | **yes** (20-30 div, about 200 Chaos) | assumes first-try fracture |
| 10 Spirit amulet | yes | **yes** (materials + 60 div) | confirm catalyst names on video |
| 11 sword | yes | **yes** (30-70 div) | several variants |
| 12 melee gloves | yes, after forgemarks | weak | batch plus reforge |
| 13 spirit chest | later (bloodmark, reforge) | no | planner cannot express |
| 14 armour chest | yes, after forgemarks | weak | batch cost |
| 15 boots | armour: after forgemarks | weak | batch cost |
| 16 helmet | yes, after forgemarks | weak (2 div per try) | cost per try only |
| 17 sceptre | no | no | steps missing |

## Still missing
- Jewels: no creator route found for 1.0 rules.
- Wand, focus, crossbow, quarterstaff, spear: no creator route read.
- Quiver: no video route. Deadeye rings: no lightning-specific route.
- Amulet with +3 projectile and life/attributes: only route 4 (excerpt).

Excluded: guides-factory gloves and amulet guides (2026-12-07 or older video base, pre-release); sites selling currency.
