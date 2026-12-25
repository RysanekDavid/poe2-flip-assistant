import { MATS } from "./craftMaterials";
import { GUIDES_2 } from "./craftGuideData2";
import { PUTREFACTION_MATS } from "./craftRecipeData";
import { CHEAP_BASE_FLOOR_EX } from "./craftValuation";
import type { CraftRecipe } from "./craftRecipes";
import { ALL_PREVIEWS as PREVIEWS } from "./craftPreview/allPreviews";

/**
 * Second batch of curated recipes (docs/kb/creator-videos.md, "Recipe candidates for the app"
 * items 1-5,7,8 — #6 gem_corrupt_discount deliberately skipped, and #4, the chaos-spammed Spirit
 * amulet, replaced by the desecration loop in craftRecipeData10.ts). Split from craftRecipeData.ts
 * to keep both files under the 500-line cap; concatenated into RECIPES there.
 *
 * Every material id is verified against the live DB (see testCraftMargin's id gate). hitRate =
 * probability an attempt yields the SELLABLE result the `result` leg searches (NOT the jackpot
 * rate) — reasoning is in each recipe's comment. qtyPerAttempt folds probabilistic re-tries in.
 */
export const RECIPES_2: CraftRecipe[] = [
  // 1) Body-armour clone of boots_putrefaction — same ~36-ex slot machine, highest-demand slot.
  //    hitRate 0.3: identical mechanic to the boots recipe (KB: ≥1 div avg profit, ~1-in-3 sellable).
  {
    key: "armour_putrefaction",
    domain: "armour",
    label: "Body Armour · putrefaction ES",
    base: {
      label: "Cheap rare body armour (not desecrated)",
      minAskEx: CHEAP_BASE_FLOOR_EX, // honest price ~1 ex — the default 0.05 floor would reject every real ask
      category: "armour.chest",
      rarity: "rare",
      ilvlMin: 80,
      stats: [],
      note: "Cheapest rare ilvl80+ body armour on an ES/ES-hybrid base — desecrated prefixes follow the base's defence type, and this recipe leans ES (caster buyers). 3-mod rares fine (all wiped). Non-corrupted (trade filters it), non-desecrated (eyeball).",
    },
    result: {
      label: "Corrupted rare body armour · 200 ES + res",
      category: "armour.chest",
      rarity: "rare",
      ilvlMin: 80,
      esMin: 200,
      corrupted: true, // the putrefaction omen corrupts — uncorrupted listings are a different product
      stats: [{ text: "+#% total Elemental Resistance", min: 60, group: "pseudo", tier: 2 }],
      note: "Valued from instant-buyout CORRUPTED comparables: 200+ ES body armour with 60%+ total elemental res when enough are listed (else 200+ ES alone). Recorded batch sold 1/2/6/6/10/13 div — most hits sit well under the top roll.",
    },
    materials: PUTREFACTION_MATS,
    hitRate: 0.3,
    guide: GUIDES_2.armour_putrefaction!,
    preview: PREVIEWS.armour_putrefaction,
  },

  // 2) Kolr's Hunt first, roll the +2, fracture-lock it (1-in-4), then Whittle and desecrate
  //    (anime princess, 2026-12-21). hitRate 0.15: no attempts stated; the 1-in-4 fracture shaded for
  //    the finishing steps, because a missed fracture restarts the whole base.
  {
    key: "gloves_projectile_plus2",
    domain: "armour",
    label: "Gloves · +2 Projectile Skills",
    base: {
      label: "Normal glove base (ilvl 75+)",
      minAskEx: CHEAP_BASE_FLOOR_EX, // honest price ~1 ex — the default 0.05 floor would reject every real ask
      category: "armour.gloves",
      rarity: "normal",
      ilvlMin: 75,
      stats: [],
      note: "NORMAL Polished Bracers, Barbed Bracers, Secured Wraps or Vaal Wraps, ilvl 75+ — the search cannot name four base types, so it takes the cheapest normal glove.",
    },
    result: {
      label: "Rare gloves · Fractured +2 Projectile Skills",
      category: "armour.gloves",
      rarity: "rare",
      ilvlMin: 75,
      stats: [
        { text: "# to Level of all Projectile Skills", min: 2, group: "fractured", tier: 1 },
        { text: "Adds # to # Lightning Damage to Attacks", tier: 2 },
        { text: "#% increased Attack Speed", tier: 2 },
      ],
      note: "Valued from instant-buyout comparables with a FRACTURED +2 Projectile Skills, plus flat lightning and attack speed when enough are listed (else the fractured +2 alone).",
    },
    materials: [
      { material: MATS.artificers, qtyPerAttempt: 1, note: "Socket for Kolr's Hunt, before rolling." },
      { material: MATS.kolrsHunt, qtyPerAttempt: 1, note: "Socket-bound: lost with the base." },
      { material: MATS.perfectTransmute, qtyPerAttempt: 1, note: "Modifier-level 70 floor." },
      { material: MATS.perfectAug, qtyPerAttempt: 1 },
      { material: MATS.perfectRegal, qtyPerAttempt: 1 },
      { material: MATS.exalted, qtyPerAttempt: 1, note: "The 4th modifier before the fracture." },
      { material: MATS.chaos, qtyPerAttempt: 1, countUnknown: true, note: "AT LEAST: no count is stated. The route's own warning is possibly thousands of Chaos Orbs." },
      { material: MATS.fracturing, qtyPerAttempt: 1, note: "1 in 4 at exactly four fracturable modifiers." },
      // Everything below is bought only for the 1 base in 4 whose +2 fractured, hence the ×1/4.
      { material: MATS.omenWhittling, qtyPerAttempt: 0.5, note: "2 per fractured base (our estimate), ×1/4." },
      { material: MATS.omenSinistralExaltation, qtyPerAttempt: 0.25, note: "Keeps the exalt on a prefix, so a suffix stays open. ×1/4." },
      { material: MATS.perfectExalted, qtyPerAttempt: 0.25, note: "×1/4." },
      { material: MATS.ancientRib, qtyPerAttempt: 0.5, note: "The first reveal and one retry (our estimate), ×1/4." },
      { material: MATS.omenAbyssalEchoes, qtyPerAttempt: 0.5, note: "One per reveal, ×1/4." },
      { material: MATS.omenLight, qtyPerAttempt: 0.25, note: "With an Annulment, removes one missed reveal. ×1/4." },
      { material: MATS.annul, qtyPerAttempt: 0.25, note: "Paired with Omen of Light. ×1/4." },
    ],
    hitRate: 0.15,
    guide: GUIDES_2.gloves_projectile_plus2!,
    preview: PREVIEWS.gloves_projectile_plus2,
  },

  // 3) Natural crit + Astrid's crafted slot + alloy-forced cast speed + perfect-exalt spell damage.
  //    hitRate 0.3: each guaranteed step is deterministic; the gate is the final T1 'gain' exalt
  //    (~1-in-3 to 1-in-4) plus the buggy mana-block conversion, but a miss still sells as a mid wand.
  {
    key: "wand_alloy_crystallisation",
    domain: "weapon",
    label: "Wand · alloy crystallisation (budget)",
    base: {
      label: "Cheap wand · existing/open crit",
      category: "weapon.wand",
      rarity: "rare",
      ilvlMin: 80,
      stats: [{ text: "#% increased Critical Hit Chance for Spells" }],
      note: "~5 div rare wand with a natural T3+ crit mod, an open suffix and 2 junk prefixes, ilvl 80+. The alloy and the Essence of the Abyss each remove one of those prefixes.",
    },
    result: {
      label: "Rare wand · cast speed + spell dmg + crit",
      category: "weapon.wand",
      rarity: "rare",
      ilvlMin: 80,
      stats: [
        // 1.0.0 replaced "increased Spell Damage" on wands with "more" (MoreSpellDamageOnWeapon4 = 32–36%)
        { text: "#% more Spell Damage", min: 32, tier: 1 },
        { text: "#% increased Cast Speed", min: 15, tier: 1 },
        { text: "#% increased Critical Hit Chance for Spells", tier: 1 },
        { text: "# to maximum Mana", tier: 2 },
      ],
      note: "Valued from instant-buyout comparables: 32%+ more spell damage, cast speed 15%+ and crit for spells, plus a mana line when enough are listed. Typical sale ~80-100 div; the T1 'gain' tail sits above the band.",
    },
    materials: [
      { material: MATS.artificers, qtyPerAttempt: 1, note: "The socket for Astrid's Creativity." },
      { material: MATS.astridsCreativity, qtyPerAttempt: 1, note: "Rune: 'Can have 1 additional Crafted Modifier' (limit 1)." },
      { material: MATS.omenSinistralCrystallisation, qtyPerAttempt: 2, note: "One for the alloy, one for the Essence of the Abyss: each then removes a prefix, so the crit suffix survives." },
      { material: MATS.transcendentAlloy, qtyPerAttempt: 1, note: "On wands a SUFFIX: (26–31)% increased Cast Speed + (7–11)% of Elemental Damage as Extra Cold (poe2db)." },
      { material: MATS.essenceOfTheAbyss, qtyPerAttempt: 1, note: "Mana-block route: marks a mod for the Jawbone conversion." },
      { material: MATS.preservedJawbone, qtyPerAttempt: 1.5, note: "Converts the mark to a Desecrated slot — the conversion bug needs repeat attempts (~1.5 avg)." },
      { material: MATS.omenGreaterExaltation, qtyPerAttempt: 1 },
      // KB §1: Perfect Exalted Orb floor = modifier level 50 — the odds below assume it, so price the Perfect orb
      { material: MATS.perfectExalted, qtyPerAttempt: 1, note: "Perfect-exalt the last prefix for T1 spell damage / elemental-gain (~1-in-3 to 1-in-4; mod-level-50 floor)." },
      { material: MATS.annul, qtyPerAttempt: 0.5, note: "Fail path: recover from a bad hit before re-slamming." },
    ],
    hitRate: 0.3,
    guide: GUIDES_2.wand_alloy_crystallisation!,
    preview: PREVIEWS.wand_alloy_crystallisation,
  },

  // 6) Quarterstaff desecrate-FIRST crit — a staff's Amanamu mods are fire, combo, penetration and Spirit
  //    efficiency, none crit or physical, so no Omen of the Liege: blind desecration with a hard stop-loss.
  //    hitRate 0.3: comparable to the bow craft but without the Liege-forced jackpot.
  {
    key: "quarterstaff_desecrate_crit",
    domain: "weapon",
    label: "Quarterstaff · desecrate-first crit",
    base: {
      label: "Magic quarterstaff · top flat-roll",
      category: "weapon.warstaff",
      rarity: "magic",
      ilvlMin: 80,
      stats: [{ text: "#% increased Physical Damage", min: 60 }],
      note: "Magic quarterstaff bought near the TOP of its flat-roll range, ~4 div. Base roll RANGE matters as much as the affix — bottom-of-range is poor value even at the same price.",
    },
    result: {
      label: "Rare quarterstaff · ~490 pdps crit",
      category: "weapon.warstaff",
      rarity: "rare",
      ilvlMin: 80,
      pdpsMin: 400, // 1.0.0: top quarterstaff base dps −11%, two-hand added damage −9% (was 450)
      // weapon crit damage is the local "+#% to" stat; "#% increased Critical Damage Bonus" is the global one
      stats: [{ text: "#% to Critical Damage Bonus", tier: 2 }],
      note: "Valued from instant-buyout comparables: 400+ pdps rare quarterstaff with a Crit Damage Bonus line when enough are listed (else pdps alone). Crit Damage Bonus plus increased Critical Hit Chance push real sales to 6-9+ div off a ~4 div base.",
    },
    materials: [
      { material: MATS.greaterEssenceAbrasion, qtyPerAttempt: 1, note: "Guaranteed flat Physical." },
      { material: MATS.preservedJawbone, qtyPerAttempt: 1, note: "Desecrate FIRST, without Omen of the Liege: the staff's Amanamu mods carry no crit or physical damage." },
      { material: MATS.omenAbyssalEchoes, qtyPerAttempt: 1, note: "Reroll the desecration options once." },
      { material: MATS.exalted, qtyPerAttempt: 1.5, note: "1-2 slams ONLY if the desecration hit — the stop-loss is the edge (~1.5 expected)." },
      { material: MATS.artificers, qtyPerAttempt: 1, note: "Socket for a Greater Iron Rune (rune ~1 ex, not tracked)." },
    ],
    hitRate: 0.3,
    guide: GUIDES_2.quarterstaff_desecrate_crit!,
    preview: PREVIEWS.quarterstaff_desecrate_crit,
  },

  // 7) Cheap magic amulet → guaranteed T1 rarity + desecrated jackpot. hitRate 0.5: Greater Essence of
  //    Opulence GUARANTEES the T1-rarity result the leg searches, so nearly every attempt is sellable;
  //    the ~1-in-15 Spirit/Rarity jackpot is upside not priced into the floor.
  {
    key: "amulet_desecrated_beginner",
    domain: "jewellery",
    label: "Amulet · beginner desecrated",
    base: {
      label: "Cheap magic amulet (open prefix)",
      category: "accessory.amulet",
      rarity: "magic",
      ilvlMin: 75,
      stats: [],
      note: "Any cheap MAGIC amulet base (~2 div), open prefix preferred. ~4 div all-in.",
    },
    result: {
      label: "Rare amulet · T1 Rarity",
      category: "accessory.amulet",
      rarity: "rare",
      ilvlMin: 75,
      // No tier-2 Spirit / 2nd-Rarity stat: hitRate 0.5 is the GUARANTEED T1-rarity outcome, and
      // pricing the ~1-in-15 jackpot archetype at that rate would overstate EV several-fold.
      stats: [{ text: "#% increased Rarity of Items found", min: 15, tier: 1 }],
      note: "Valued from instant-buyout comparables with the guaranteed T1 Rarity — the ~1-in-15 Spirit/Rarity desecration jackpot is upside NOT priced in. Rarity is low-value very early league.",
    },
    materials: [
      { material: MATS.perfectAug, qtyPerAttempt: 1, note: "On the open prefix (accept life/ES/evasion/Spirit/rarity)." },
      { material: MATS.greaterEssenceOpulence, qtyPerAttempt: 1, note: "Guaranteed T1 Rarity — the sellable floor." },
      { material: MATS.omenSinistralNecromancy, qtyPerAttempt: 1, note: "Forces the desecrated roll to a prefix (jackpot: Spirit or 2nd Rarity)." },
      { material: MATS.preservedCollarbone, qtyPerAttempt: 1 },
      { material: MATS.omenGreaterExaltation, qtyPerAttempt: 1 },
      { material: MATS.exalted, qtyPerAttempt: 1, note: "2 mods in one slam (accept filler)." },
    ],
    hitRate: 0.5,
    guide: GUIDES_2.amulet_desecrated_beginner!,
    preview: PREVIEWS.amulet_desecrated_beginner,
  },

];
