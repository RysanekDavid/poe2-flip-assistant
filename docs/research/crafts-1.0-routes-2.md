# PoE2 1.0.x craft routes, part 2: XTheFarmerX and the gaps (collected 2026-12-25)

Czech version: [crafts-1.0-routes-2.cs.md](crafts-1.0-routes-2.cs.md). Part 1: [crafts-1.0-routes.md](crafts-1.0-routes.md) (routes 1-17; numbering continues here).

## How to read

- **[s]** stated by the source, **[i]** inferred by us, **[m]** missing. Numbers without a mark in a route are [s].
- **T2** = auto-caption text that came bundled in a page fetch by a search service (see below). **W** = written page. **X** = search excerpt only.
- "Data" = committed catalog 1.0.1 (RePoE 1.0.1.2.2) and `src/data/poe2/entities.json.gz`.
- Every route is **[single-source]** and not fact-checked by a second agent. Do not ship from this file without that.
- Completeness: **Full** (ordered steps, materials, cost), **Steps** (no usable cost), **Partial**.

### Access limits in this pass

- `youtube-transcript-api` was blocked on the first request; no further library requests were made.
- One later page fetch of `laE4-h21Fg4` (asked for description and chapters) also returned the whole caption text. It is used in route 18 and marked T2. It was not repeated for any other video. Drop route 18's detail if you consider this a workaround of the block.
- The Mobalytics profile guides page answered 403, so no Mobalytics page was fetched afterwards; Mobalytics content below is from search excerpts.

## A. XTheFarmerX since 2026-12-11

| Item | Date | What it is | Read |
|---|---|---|---|
| [How To Craft Spirit +3 Amulets With The Double Fracture Essence Cycle Tech!](https://www.youtube.com/watch?v=laE4-h21Fg4) | 2026-12-21 | crafting, route 18 | captions (T2), chapters |
| [The Two BEST Ways To Craft +2 Proj Gloves Craft (Double Fracture Essence Cycle Tech)](https://www.youtube.com/watch?v=nMAnCiIoKEo) | about 2026-12-23 [i] | crafting, route 19 | title and chapters only |
| [100K Gold And NO Currency - EP 1 Zero To Mirror Hideout Only](https://www.youtube.com/watch?v=JCb7piBSUyI) | 2026-12-20 | challenge series; chapters show "Abyss Tablet Crafting" 14:06 (tablets, not gear) | chapters only |
| [My Favorite Build of 1.0 / Speedy Sunder Titan](https://www.youtube.com/watch?v=iDO04LsirCM) | about 2026-12-18 [i] | build video; [written build](https://mobalytics.gg/poe-2/builds/xthefarmerx-sunder-shroud-titan-slammer) wants +2 melee gloves and a +3 amulet (X) | excerpt |

- **The Twitch title "New Ammy Craft (free omen of light tech)" is route 18.** Its chapter at 6:14 is named "Free Omen Of Light Tech".
- **Shorts: not covered.** No XTheFarmerX Short with a craft could be listed. Search returned clip channels and a ring Short with no confirmed author.
- A TikTok promoting a "+4 skill amulet" guide (https://youtu.be/shM1gUJ8y2U) is undated; probably pre-1.0 [i], not opened.
- [poebuilds author page](https://www.poebuilds.cc/poe2/author/xthefarmerx) lists no crafting video newer than "3mo ago", so it lags the channel.

### 18. +3 projectile amulet with Spirit, reusable prefix desecration (Full)

XTheFarmerX, 2026-12-21, https://youtu.be/laE4-h21Fg4 (T2). A [Japanese summary](https://note.com/poe2note/n/n84251fe7c43c) (2026-12-23, free part) confirms the loop and its conditions, and reports no second creator reproducing it.

- **Target:** +3 projectile (or +3 other) suffix, two more wanted suffixes, Spirit 43+ prefix, two fractured prefixes of any kind.
- **Base:** amulet with +3 projectile and two good or two open suffixes. Not fractured, not corrupted, **no crafted and no desecrated suffix** (0:59). Item level [m] (data: +3 needs 75). Bought for about 1-3 div; gold-rarity bases cost more and sell higher.
- **Self-made base (4:00):** magic amulet with the level suffix; Greater Essence of the Body (life prefix); Adaptive Catalysts to attributes; Omen of Catalysing Exaltation + Omen of Greater Exaltation + Omen of Dextral Exaltation + Greater Exalted Orb (two suffixes).
- **Steps:**
  1. Have three prefixes, ideally one of them mana (it then cannot come back as a fractured prefix).
  2. **Auric Gold on the two other prefixes, then one reforge.** Both come back as random fractured prefixes. They may be anything.
  3. Omen of Sinistral Necromancy + Preserved Collarbone: the only unfractured prefix is replaced by a desecrated one. Reveal, look for Spirit. No Abyssal Echoes ("too expensive").
  4. **On a miss:** use a crafted **prefix** source, Runic Alloy (he paid 3 ex) or Perfect Essence of Enhancement. It can only remove the desecrated prefix. Then step 3 again, which removes the crafted mod. Repeat until Spirit. No Omen of Light and no Crystallisation omen.
  5. Never use Essence of the Breach here: its mod is fractured and takes the crafted slot for good.
  6. At the end apply attribute catalysts again; they also raise the implicit.
- **Why it works [i]:** three prefixes are full and two are fractured, so both the alloy and the bone have exactly one legal target. With an open prefix slot the alloy can hit a suffix.
- **Does not work for +4:** that needs the crafted Breach quality, which blocks the loop (11:28).
- **Cost (2026-12-21):** Auric Gold about 1 2/3 div each (about 3.5 div for two); Omen of Light 17 div (the thing being avoided); Omen of Sinistral Necromancy and Preserved Collarbone about 7 and 5 chaos; about half a div per reroll; about 10 div on average for Spirit; about 35 div total to make a 50 div amulet. His shown item priced at 40-45 div.
- **Attempts:** about 5 rerolls shown. **Luck:** the two reforged prefixes (cosmetic), the suffix slam, the Spirit reveal. His estimate is 1 in 20-25 per reveal for Spirit 43+ (his own mod weights; our data has no weights).

### 19. +2 projectile gloves, two ways (Partial: chapters only)

XTheFarmerX, https://youtu.be/nMAnCiIoKEo. Chapters: intro 0:00, setting up base 0:57, high-end example 3:47, pricing and cost 7:08, budget base setup 9:16. The title names the same double-fracture essence cycle. **Steps, base, item level, costs and attempts: [m].** For gloves the loop would use Incurable or Undying Hide instead of Auric Gold, with Kolr's Hunt for +2 [i]; do not build from this. **Highest-value unread video.**

### Our recipes that come from this creator's pre-1.0 videos

From `src/core/craftProvenanceData.ts`; `craftProvenanceData2.ts` and `3.ts` cite him nowhere.

| Recipe id | Source video | 1.0 replacement by him |
|---|---|---|
| `amulet_fracture_plus3` | [J7PxG6k6gts](https://youtu.be/J7PxG6k6gts), 2026-06-03 | partly: route 18 (different method, no Fracturing Orb) |
| `amulet_giga_spirit` | same | yes for +3: route 18 |
| `amulet_desecrated_beginner` | same | none found |
| `bow_amanamu` | [ZEXG6K_7Nyg](https://www.youtube.com/watch?v=ZEXG6K_7Nyg), 2026-05-31 | none found |
| `quarterstaff_desecrate_crit` | same | none found |
| `wand_alloy_crystallisation` | [SlwiQGb5l4U](https://www.youtube.com/watch?v=SlwiQGb5l4U), 2026-06-20 | none found |
| `boots_putrefaction`, `boots_putrefaction_ev`, `armour_putrefaction` | [Gdc5I2BmBGY](https://www.youtube.com/watch?v=Gdc5I2BmBGY) | none found |
| `ring_catalysing_exalt` | anecdote, video not located | none found |

His two 0.4-era ring videos (kE8Tn32yNp0, _sSjC5LX_Ck) feed `src/data/poe2/craft/routes/ring-attack-flat.json`; no 1.0 replacement found. "None found" means none in what could be listed, not that none exists.

## B. Gap routes from other creators

### 20. Elemental or phys dagger / one-hander, double desecration (Full)

KingPinUwU, 2026-12-22, [video](https://www.youtube.com/watch?v=rA08humMt0Y) via [PoExile](https://poexile.com/news/2026-12-22-kingpinuwu-double-desecrate/) (W). Also fits swords, maces, quarterstaves; not bows or crossbows (Haste does not go on them).

- **Base:** magic weapon (example Spectral Kris) with tier 2+ elemental damage prefix and a wanted suffix, about 1 div. Item level [m].
- **Steps:** Greater Essence of Haste (23-25% attack speed); Omen of Dextral Exaltation + Greater Exalted; Preserved (or Ancient) Jawbone, optional Echoes. Good reveal: Greater Exalted on the last prefix.
- **Miss:** leave the last prefix open; Sanguine Iron (or Sovereign Iron) on the desecrated mod; second Preserved Jawbone; reforge; reveal. A bad final exalt: Sanguine Iron, one reforge.
- **Cost (2026-12-22):** under 3 div per attempt, against about 13 with Omen of Light. **Attempts:** 8, of which 3 good. **Luck:** reveals and the reforge.

### 21. Physical dagger (Steps)

Lolcohol, "Mid-Tier Dagger Crafting Guide", updated 2026-12-21, https://mobalytics.gg/poe-2/guides/mid-tier-dagger-crafting-guide (X).

- **Base:** magic Plate Piercer with high % physical and any suffix. Item level [m].
- **Target:** flat physical, % physical + accuracy hybrid, attack speed.
- **Steps:** Greater Essence of Abrasion; Omen of Dextral Necromancy + Preserved Jawbone; Greater or Perfect Exalted on the last prefix; reforge; 20% quality, Artificer's Orb, Greater Iron Rune or Saqawal's Rune of the Sky.
- **Miss:** unwanted desecrated suffix: Bloodvial of Komaki (first time) or Sanguine Iron (once already bloodmarked), then desecrate again. Unwanted prefix: Sanguine Iron before the reforge.
- **Cost:** [m]; buys 2-5 of each retry material. **Luck:** reveal, slam, reforge, bloodmark.

### 22. Cheap elemental two-handed sword (Steps with material cost)

4Easy, 2026-12-20, [video](https://www.youtube.com/watch?v=8SGyWShTEEU) via [PoExile](https://poexile.com/crafting/methods/elemental-two-hand-sword/) (W).

- **Base:** magic Khanda, Holy Longsword or Lithe Blade with +4 or +5 melee and an added-fire or elemental suffix/prefix, item level 72-82; about 4 div.
- **Steps:** Greater Essence of Haste; Omen of Sinistral Necromancy + Omen of the Liege + Preserved Jawbone; reveal fire penetration; two Greater Exalted; optional Sanguine Iron on the worst mod and one reforge.
- **Miss:** [m] beyond the bench. **Cost (2026-12-20):** materials about 10 chaos; Sanguine Iron about 19 chaos. **Attempts:** [m]. **Luck:** reveal, two slams.

### 23. Wand or staff, budget (Steps)

PaintMasterPoE, "[1.0] Low Budget Equipment Crafting Guide", updated 2026-12-20, https://mobalytics.gg/poe-2/profile/paintmaster/guides/recoup-chronomancer-gear-crafting-guide (X); partly restated by [PoExile wands](https://poexile.com/crafting/items/wands/) (W). The page title still says 0.5; it carries a "Update for 1.0" note.

- **Base:** magic staff with +3 cold spells and cast speed, under 10 ex or 1 chaos (staff example). Item level just under 65 so Crimson Iron works.
- **Steps:** Greater Essence of Sorcery; Preserved Jawbone; reveal (extra damage prefix, cast speed or crit suffix); two Exalted Orbs.
- **Miss:** Crimson Iron on up to 3 bad mods, one reforge. **Cost total, attempts:** [m].

### 24. Spell focus (Partial)

Same PaintMaster guide (X). Focus with +1 all spells, no fractured mod, no cast speed, item level under 65. Exalted Orbs to fill; Transcendent Alloy; Crimson Iron on up to 4 bad mods. Cost, attempts: [m]. Above item level 64, GhazzyTV uses Incurable Hide on a focus ([PoExile foci](https://poexile.com/crafting/items/foci/), W).

### 25. Ignite crossbow (Partial)

Redviles, notes from an Ignite Grenade Gemling guide, via [exilesbase](https://exilesbase.com/blog/poe2-weapon-crafting-1-0) (W, 2026-12-20; no video).

- **Base:** Extravagant Crossbow, item level 81+, two or three sockets.
- **Steps:** while magic, add a suffix and Bloodvial of Komaki; Perfect Augmentation / Annulment until a usable prefix; Omen of Dextral Crystallisation + Sovereign Alloy (or Prismatic Alloy with Astrid's Creativity); Greater or Perfect Exalted; Ancient Jawbone + Echoes; Passion of Aldur last.
- **Cost, attempts, miss rules:** [m]. Reforge step order unclear.

The same page has FGKorbyn21's sword batch (about 15 div for a dozen, four sold 2-12 [unit i: div]) and Ronarray's greatsword (no cost); both overlap part 1 route 11.

### 26. Cheap belt and amulet flips (Full)

SaVeQ, 2026-12-15, [video](https://www.youtube.com/watch?v=oUTyyxLZMIQ) via [PoExile](https://poexile.com/news/2026-12-15-saveq-50d-simple-crafts) (W). Launch-day prices.

- **Belt:** rare belt with two good suffixes (about 4 chaos), item level 71+; Omen of Sinistral Exaltation + Exalted (life prefix); Omen of the Blackblooded + Collarbone (grade [m]); reveal a resistance. About 50 ex in, listed 2 div.
- **Amulet:** amulet with +melee or +projectile levels and an open prefix; one Exalted for Spirit. Listed about 1-5 div; base 25 ex in one example.
- **Miss:** sell or discard [i]. **Luck:** slam, reveal.
- A second SaVeQ belt method (Bloodvial of Sevira on minion belts, 2026-12-20) is summarised [here](https://exile.codex-wiki.com/guides/poe2-how-i-made-500-divines-crafting-minion-belts-with-new): about 1 div base + about 1 div materials, 25-belt demonstration.

## C. Still no creator route

| Slot | Found | Missing |
|---|---|---|
| Spear | Opulent Exile, [accuracy/crit spear](https://www.youtube.com/watch?v=XXq3BD7czdA), title only | every step |
| Quarterstaff | nothing dedicated; route 20 applies [i] | a quarterstaff source |
| Minion amulet | MinionCasualMaster, [+4 minion amulet](https://www.youtube.com/watch?v=w61ius9xOiY), title only | every step |
| Jewels | only a pre-release guide (guides-factory, 2026-12-07, excluded) | a 1.0 creator route |
| Quiver | nothing new | a route with cost |
| Lightning rings | nothing new | part 1 route 6 has no cost |

rankedboost has 1.0 orb-by-orb pages for spears, quarterstaves and crossbows; they are not creator routes and give no cost, so they are not listed as routes.

## D. Checks against our data

**Confirmed:** amulet +3 projectile at level 75; Spirit tiers 43-46 (level 46) and 47-50 (level 54), so his "45+" is upper T2 or T1 [i]; Runic Alloy writes a crafted amulet prefix (6-10% runic ward); Perfect Essence of Enhancement writes a crafted prefix (20-30% global defences); Essence of the Breach mod is crafted; Greater Essence of Haste 23-25% on daggers; Sinistral Necromancy + Liege can give fire penetration on a two-handed sword; all materials named above that were looked up exist in `entities.json.gz`.

**Contradictions or open points**

| Claim | Issue |
|---|---|
| Route 19 "essence cycle" on gloves | method not read |
| Route 23 guide title "[0.5]" but "updated for 1.0" | mixed-patch page; check each step |
| Route 25 bloodmark on a magic item | PoExile says reforging magic items is not fully confirmed |
| Lolcohol and PaintMaster quotes | excerpts, not full pages |
| Route 18 odds (1 in 20-25) | creator's own weights, unverifiable from our data |

**What the planner lacks** (part 1 section C still applies)

- Forgemarks and the reforge, so routes 18, 20-24 cannot be planned.
- The "one legal target" loop: fractured prefixes + crafted source removes the desecrated mod, bone removes the crafted mod. It is a cheap substitute for Omen of Light and should be a planner method once forgemarks exist. Runic Alloy on amulets is already in `alloyOutcomes.ts`.
- Bloodmarks; Transcendent, Prismatic and Sovereign alloys on weapons and foci.

## E. What can become a recipe

| # | Recipe | Benchmark | Blocker |
|---|---|---|---|
| 18 Spirit amulet | **yes** | **yes** (about 35 div) | second-source check of the loop; planner forgemarks |
| 20 double desecrate | **yes** | **yes** (under 3 div, 3 of 8) | item level |
| 21 phys dagger | yes | no | no cost |
| 22 elemental sword | yes | weak | base price, no attempts |
| 23 wand/staff | yes | no | no total |
| 24 focus | later | no | alloy support, cost |
| 25 crossbow | no | no | partial |
| 26 belt | **yes** (cheap flip) | yes (about 50 ex) | collarbone grade |
| 19 gloves | no | no | not read |

## Next reads (when the transcript block lifts)

`nMAnCiIoKEo` (XTheFarmerX gloves), `w61ius9xOiY` (minion amulet), `XXq3BD7czdA` (spear), `2XCNx-nGk_o` (Fubgun mirror bow), `6QoaeNprIXw` (Fubgun gas arrow gear).
