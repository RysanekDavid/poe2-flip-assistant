import { MATS } from "./craftMaterials";
import { GUIDES } from "./craftGuideData";
import { CHEAP_BASE_FLOOR_EX } from "./craftValuation";
import type { CraftRecipe } from "./craftRecipes";
import { ALL_PREVIEWS as PREVIEWS } from "./craftPreview/allPreviews";

/**
 * The five curated recipes, transcribed from the user's guide collection (crafting chat +
 * Fubgun / XTheFarmerX videos). Kept in their own module (data, not logic) so craftRecipes.ts
 * stays a small types file. Material ids are verified against the live ninja economy;
 * hitRate / qtyPerAttempt / stat mins are guide-derived estimates — see each `note`.
 *
 * qtyPerAttempt is EXPECTED consumption per attempt (probabilistic re-tries folded in);
 * materials a guide only spends after a hit are either excluded (paid out of profit, noted)
 * or included when they dominate the attempt cost.
 */
// Shared bill of materials for both putrefaction boot variants AND the body-armour variant in
// craftRecipeData2.ts — the process is identical, only the base's defence pool differs.
export const PUTREFACTION_MATS: CraftRecipe["materials"] = [
  { material: MATS.scrap, qtyPerAttempt: 14, note: "~14 scraps avg to 20% quality — BEFORE the omen (it corrupts)." },
  { material: MATS.artificers, qtyPerAttempt: 2, note: "Both sockets BEFORE the omen." },
  { material: MATS.omenPutrefaction, qtyPerAttempt: 1 },
  {
    material: MATS.preservedRib,
    qtyPerAttempt: 1,
    note: "Preserved tier — Gnawed Rib caps at item level 64 and FAILS on the ilvl 82+ bases this craft needs ('Item Level is too high').",
  },
  {
    material: MATS.omenAbyssalEchoes,
    qtyPerAttempt: 0.3,
    note: "Optional reroll insurance — activate only when a reveal offers junk on an already-good item (~1 in 3 runs).",
  },
];

/** Boots take one augment socket from Artificer's Orbs, body armour two. */
const BOOT_PUTREFACTION_MATS: CraftRecipe["materials"] = PUTREFACTION_MATS.map((m) =>
  m.material.id === MATS.artificers.id ? { ...m, qtyPerAttempt: 1, note: "The socket BEFORE the omen." } : m,
);

export const RECIPES: CraftRecipe[] = [

  // 2) Guaranteed-attack-speed phys bow: essence crit + Liege-forced Amanamu suffix.
  {
    key: "bow_amanamu",
    domain: "weapon",
    label: "Bow · phys crit + Amanamu AS",
    base: {
      label: "%phys bow base (Warmonger/Obliterator)",
      category: "weapon.bow",
      rarity: "magic",
      ilvlMin: 75,
      stats: [{ text: "#% increased Physical Damage", min: 60 }],
      note: "Magic %phys base, ilvl 75+ (82 for T1 %phys, pricier). Warmonger base physical DPS is 84 to the Obliterator's 80.5 (1.0.0); the Obliterator keeps its Bow Rain implicit. AUG a one-mod magic base first.",
    },
    result: {
      label: "Rare bow · 360+ pdps",
      category: "weapon.bow",
      rarity: "rare",
      ilvlMin: 75,
      pdpsMin: 360, // 1.0.0: Obliterator base dps about −16%, Warmonger unchanged (was 400)
      stats: [
        // weapon attack speed is the LOCAL stat; the plain text is the global (jewel/glove) mod
        { text: "#% increased Attack Speed (Local)", min: 12, tier: 1 },
        { text: "#% increased Critical Hit Chance", tier: 2 }, // 1.0.0: martial crit mods are local % increased
      ],
      note: "Valued from instant-buyout comparables: 360+ pdps rare bow with the Amanamu-tier 12%+ attack speed, plus a crit line when enough are listed (else pdps + attack speed alone).",
    },
    materials: [
      { material: MATS.greaterEssenceSeeking, qtyPerAttempt: 1, note: "Guaranteed crit mod (crit-swap enabler)." },
      { material: MATS.omenDextralNecromancy, qtyPerAttempt: 1, note: "Jawbone desecration → suffix." },
      { material: MATS.omenTheLiege, qtyPerAttempt: 1, note: "Forces an Amanamu mod — attack speed is the jackpot of its 3-mod pool." },
      { material: MATS.preservedJawbone, qtyPerAttempt: 1, note: "Ancient tier on expensive bases only." },
      // KB §5: the Dextral-forced Amanamu reveal is suffix-only — Attack Speed 12–18% > Pierce
      { material: MATS.omenAbyssalEchoes, qtyPerAttempt: 1, note: "One reroll of the suffix reveal: Attack Speed 12–18% (jackpot) > Pierce." },
      { material: MATS.omenGreaterExaltation, qtyPerAttempt: 1 },
      { material: MATS.greaterExalted, qtyPerAttempt: 1, note: "Applies twice under the omen — fish the prefixes for flat phys (best) or high flat ele." },
      { material: MATS.artificers, qtyPerAttempt: 2, note: "Sockets for iron runes (runes ~1 ex each, not tracked)." },
    ],
    hitRate: 0.3,
    guide: GUIDES.bow_amanamu!,
    preview: PREVIEWS.bow_amanamu,
  },

  // 3) Catalysed double exalt slam fishing flat cold on a fire/lightning-flat magic ring.
  {
    key: "ring_catalysing_exalt",
    domain: "jewellery",
    label: "Ring · Tul's catalysed exalt",
    base: {
      label: "Magic ring · T1 flat fire/lightning",
      category: "accessory.ring",
      rarity: "magic",
      ilvlMin: 75,
      stats: [{ text: "Adds # to # Fire Damage to Attacks", min: 20 }],
      note: "T1 flat FIRE or LIGHTNING (never cold — you're slamming for cold; owning it blocks the hit). Search shows the fire variant; lightning equivalents count. Open suffix or good res roll, ≤2 div.",
    },
    result: {
      label: "Rare ring · double flat + rarity",
      category: "accessory.ring",
      rarity: "rare",
      ilvlMin: 75,
      stats: [
        { text: "Adds # to # Cold Damage to Attacks", min: 15, tier: 1 },
        { text: "#% increased Rarity of Items found", min: 15, tier: 1 },
        { text: "+#% total Elemental Resistance", min: 30, group: "pseudo", tier: 2 },
      ],
      note: "Valued from instant-buyout comparables: flat-cold + rarity rare ring with 30%+ total elemental res when enough are listed (else flat cold + rarity alone). Double-flat pieces sell above the band.",
    },
    materials: [
      { material: MATS.perfectAug, qtyPerAttempt: 1, note: "Open-suffix bases: fish rarity/res before essencing." },
      { material: MATS.greaterEssenceOpulence, qtyPerAttempt: 1, note: "Guaranteed T1 rarity (or Insulation for T3 res when rarity already rolled)." },
      // KB §4/§8: Omen of Catalysing Exaltation turns catalyst quality into a 5× tag weight at 20% (7.5× at 40%)
      { material: MATS.tulsCatalyst, qtyPerAttempt: 24, note: "~20 to reach 20% quality + 4 to re-catalyse for listing. Cold tag: 5× weight at 20% (7.5× at 40%) via Omen of Catalysing Exaltation; no brick mods in pool." },
      { material: MATS.omenCatalysingExaltation, qtyPerAttempt: 1, note: "Biases the FIRST of Greater Exaltation's two mods only (player-confirmed, wiki disputed)." },
      { material: MATS.omenGreaterExaltation, qtyPerAttempt: 1 },
      { material: MATS.greaterExalted, qtyPerAttempt: 1 },
      { material: MATS.omenSinistralNecromancy, qtyPerAttempt: 0.4, note: "Prefix desecration — only spent on slams that hit (~1/3), expected qty." },
      { material: MATS.preservedCollarbone, qtyPerAttempt: 0.4, note: "Same — hit-gated." },
      { material: MATS.omenAbyssalEchoes, qtyPerAttempt: 0.4, note: "Same — hit-gated." },
    ],
    hitRate: 0.3,
    guide: GUIDES.ring_catalysing_exalt!,
    preview: PREVIEWS.ring_catalysing_exalt,
  },

  // 4) Fracture the +3-levels mod (1-in-4), then finish out of profit.
  {
    key: "amulet_fracture_plus3",
    domain: "jewellery",
    label: "Amulet · fracture the +3",
    // The base is MAGIC, not rare (fixed 2026-09-29). S11 transcript (docs/kb/sources/transcripts/
    // 11-…amulet-craft-guide-fu.txt, intermediate section): "the start for this is going to be pretty
    // much the same. You are going to use a perfect AUG if you have an open prefix … We're going to
    // greater opulence guarantee the rarity". Greater Essence of Opulence "Upgrades a Magic item to a
    // Rare item" (entity catalog) and Augmentation needs a magic item (KB §1), so both steps only work
    // on a magic base; +3, aug roll and rarity plus one exalt give the four fracturable mods.
    base: {
      label: "Magic amulet · +3 spell skills",
      type: "Stellar Amulet",
      rarity: "magic",
      ilvlMin: 75,
      stats: [{ text: "# to Level of all Spell Skills", min: 3 }],
      note: "Magic base that already rolled the +3 (that's what you're fracturing). Stellar/gold bases sell best; an open prefix is worth ~1 div premium.",
    },
    result: {
      label: "Fractured +3 amulet",
      type: "Stellar Amulet",
      rarity: "rare",
      ilvlMin: 75,
      stats: [
        { text: "# to Level of all Spell Skills", min: 3, group: "fractured", tier: 1 },
        { text: "# to maximum Life", min: 40, tier: 2 },
      ],
      note: "Valued from instant-buyout comparables with a FRACTURED +3 Spell Skills (trade2 searches the fractured stat itself), plus 40+ life when enough are listed (else the fractured +3 alone).",
    },
    materials: [
      { material: MATS.perfectAug, qtyPerAttempt: 1, note: "Only on open-prefix bases (the magic base's second affix, KB §1). Skip it when the prefix is taken." },
      { material: MATS.greaterEssenceOpulence, qtyPerAttempt: 1, note: "Guaranteed T1 rarity." },
      // KB §2 (poe2-crafting-knowledge.md): fracture needs ≥4 mods; desecrated counts, can't be fractured
      { material: MATS.exalted, qtyPerAttempt: 1, note: "The 4th mod. A desecrated blocker no longer counts (1.0.0)." },
      { material: MATS.fracturing, qtyPerAttempt: 1, note: "1-in-4 at exactly 4 fracturable mods (the minimum). Miss = base survives as a normal +3 (resellable), only the orb is burned." },
    ],
    // 1.0.0: desecrated mods can't be fractured and the orb needs 4 fracturable mods (https://poe2db.tw/us/Version_1.0.0).
    hitRate: 0.25,
    guide: GUIDES.amulet_fracture_plus3!,
    preview: PREVIEWS.amulet_fracture_plus3,
  },


  // 6) Putrefaction slot machine on cheap rare boots — quality+sockets BEFORE the corrupting omen.
  //    Two variants sharing the process: ES bases (caster buyers) and EV bases (attack buyers) —
  //    the EV ranking decides which one pays today.
  {
    key: "boots_putrefaction",
    domain: "armour",
    label: "Boots · putrefaction ES (caster)",
    base: {
      label: "Cheap rare ES boots (not desecrated)",
      minAskEx: CHEAP_BASE_FLOOR_EX, // honest price ~1 ex — the default 0.05 floor would reject every real ask
      category: "armour.boots",
      rarity: "rare",
      ilvlMin: 82,
      esMin: 1,
      stats: [],
      note: "Cheapest rare ilvl82+ boots on an ES/ES-hybrid base (desecrated prefixes follow the base's defence type). Non-corrupted, non-desecrated — trade can't filter desecration, eyeball each base. Existing mods irrelevant (putrefies to 6).",
    },
    result: {
      label: "Corrupted rare boots · 30% MS + ES + res",
      category: "armour.boots",
      rarity: "rare",
      ilvlMin: 82,
      esMin: 40,
      corrupted: true, // the putrefaction omen corrupts — uncorrupted listings are a different product
      stats: [
        { text: "#% increased Movement Speed", min: 30, tier: 1 },
        { text: "+#% total Elemental Resistance", min: 60, group: "pseudo", tier: 2 },
      ],
      note: "Valued from instant-buyout CORRUPTED comparables: 30%+ MS on an ES base (40+ ES), with 60%+ total elemental res when enough are listed (else MS + ES alone).",
    },
    materials: BOOT_PUTREFACTION_MATS,
    hitRate: 0.3,
    guide: GUIDES.boots_putrefaction!,
    preview: PREVIEWS.boots_putrefaction,
  },

  {
    key: "boots_putrefaction_ev",
    domain: "armour",
    label: "Boots · putrefaction Evasion (attack)",
    base: {
      label: "Cheap rare evasion boots (not desecrated)",
      minAskEx: CHEAP_BASE_FLOOR_EX, // honest price ~1 ex — the default 0.05 floor would reject every real ask
      category: "armour.boots",
      rarity: "rare",
      ilvlMin: 82,
      evMin: 1,
      stats: [],
      note: "Cheapest rare ilvl82+ boots on an EVASION/EV-hybrid base. Non-corrupted, non-desecrated — trade can't filter desecration, eyeball each base. Existing mods irrelevant (putrefies to 6).",
    },
    result: {
      label: "Corrupted rare boots · 30% MS + evasion + res",
      category: "armour.boots",
      rarity: "rare",
      ilvlMin: 82,
      evMin: 300,
      corrupted: true, // the putrefaction omen corrupts — uncorrupted listings are a different product
      stats: [
        { text: "#% increased Movement Speed", min: 30, tier: 1 },
        { text: "+#% total Elemental Resistance", min: 60, group: "pseudo", tier: 2 },
      ],
      note: "Valued from instant-buyout CORRUPTED comparables: 30%+ MS on a 300+ evasion base, with 60%+ total elemental res when enough are listed — attack builds (Deadeye/Amazon) are the buyers.",
    },
    materials: BOOT_PUTREFACTION_MATS,
    hitRate: 0.3,
    guide: GUIDES.boots_putrefaction_ev!,
    preview: PREVIEWS.boots_putrefaction_ev,
  },
];
