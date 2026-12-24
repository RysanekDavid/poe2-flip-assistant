import { MATS } from "./craftMaterials";
import { GUIDES_8 } from "./craftGuideData8";
import type { CraftRecipe } from "./craftRecipes";
import { ALL_PREVIEWS as PREVIEWS } from "./craftPreview/allPreviews";

/**
 * Eighth batch (2026-10-01 creator-video wave, weapons): the bleed spear and the cold-spell wand
 * (craft-to-use: never scanned, no margin), the ilvl-80 Perfect-orb wand lottery and the +4 wand
 * with two alloys and a fracture (both priced live). Tiers/levels: committed RePoE snapshot (game
 * data 0.5.5b). qtyPerAttempt is the expected use per BOUGHT BASE. Provenance and durability:
 * craftProvenanceData3.ts.
 */

const USE_NOTE = "Craft to use: this leg is never priced — it only describes the item.";

export const RECIPES_8: CraftRecipe[] = [
  // 1) Bleed spear (Bosorkana). For your own character; hitRate is the reveal (creator: ~3 in 4).
  {
    key: "spear_bleed_abrasion_necro",
    domain: "weapon",
    purpose: "use",
    label: "Spear · bleed Abrasion + desecrated phys/accuracy (craft to use)",
    base: {
      label: "Magic spear · +3 melee levels + 150%+ physical",
      category: "weapon.spear",
      rarity: "magic",
      stats: [
        { text: "# to Level of all Melee Skills", min: 3 },
        { text: "#% increased Physical Damage", min: 150 },
      ],
      note: `${USE_NOTE} MAGIC spear with +3 or more melee levels and 150%+ increased Physical Damage (the creator's search).`,
    },
    result: {
      label: "Rare spear · +3 melee, % phys, flat phys, phys/accuracy hybrid",
      category: "weapon.spear",
      rarity: "rare",
      stats: [
        { text: "# to Level of all Melee Skills", min: 3, tier: 1 },
        { text: "#% increased Physical Damage", min: 150, tier: 1 },
      ],
      note: USE_NOTE,
    },
    materials: [
      { material: MATS.greaterEssenceAbrasion, qtyPerAttempt: 1, note: "Flat Physical prefix; makes the spear rare." },
      { material: MATS.omenSinistralNecromancy, qtyPerAttempt: 1.33, note: "One per desecration; ~1.33 at the creator's ~3-in-4 hybrid rate." },
      { material: MATS.preservedJawbone, qtyPerAttempt: 1.33, note: "One per desecration." },
      { material: MATS.omenAbyssalEchoes, qtyPerAttempt: 1.33, note: "One per reveal." },
      { material: MATS.omenLight, qtyPerAttempt: 0.33, note: "Paired with an Annulment on a missed reveal." },
      { material: MATS.annul, qtyPerAttempt: 0.33, note: "Removes only the desecrated mod under Omen of Light." },
      { material: MATS.omenGreaterExaltation, qtyPerAttempt: 1, note: "Two suffixes from one exalt." },
      { material: MATS.greaterExalted, qtyPerAttempt: 1, note: "Modifier-level 35 floor (KB §1); a Perfect Exalted Orb is the pricier option." },
      { material: MATS.whetstone, qtyPerAttempt: 20, note: "Quality to 20% — worst-case count." },
      { material: MATS.artificers, qtyPerAttempt: 1, note: "The one socket a one-handed spear takes." },
    ],
    hitRate: 0.75,
    guide: GUIDES_8.spear_bleed_abrasion_necro!,
    preview: PREVIEWS.spear_bleed_abrasion_necro,
  },

  // 2) Cold-spell wand (ASaVeQ). For your own character; every step lands, the reveal loop is optional.
  {
    key: "wand_cold_skills_sorcery_desecrate",
    domain: "weapon",
    purpose: "use",
    label: "Wand · cold spells + Liege elemental damage (craft to use)",
    base: {
      label: "Magic wand · + cold spell levels (ilvl 65+)",
      category: "weapon.wand",
      rarity: "magic",
      ilvlMin: 65, // Amanamu's (74–89)% increased Elemental Damage wand prefix is modifier level 65 (RePoE)
      stats: [{ text: "# to Level of all Cold Spell Skills", min: 1 }],
      note: `${USE_NOTE} MAGIC wand with + to Level of all Cold Spell Skills.`,
    },
    result: {
      label: "Rare wand · cold levels + spell + elemental damage",
      category: "weapon.wand",
      rarity: "rare",
      ilvlMin: 65,
      stats: [
        { text: "# to Level of all Cold Spell Skills", min: 1, tier: 1 },
        { text: "#% increased Elemental Damage", min: 74, tier: 1 },
      ],
      note: USE_NOTE,
    },
    materials: [
      { material: MATS.greaterEssenceSorcery, qtyPerAttempt: 1, note: "Spell Damage prefix; makes the wand rare." },
      { material: MATS.omenTheLiege, qtyPerAttempt: 1, note: "Guarantees an Amanamu desecration (item text)." },
      { material: MATS.omenSinistralNecromancy, qtyPerAttempt: 1, note: "Forces the prefix side." },
      { material: MATS.preservedJawbone, qtyPerAttempt: 1, note: "'Desecrates a Rare Weapon or Quiver' (item text)." },
      { material: MATS.omenAbyssalEchoes, qtyPerAttempt: 1, note: "One reroll of the offered options." },
      { material: MATS.exalted, qtyPerAttempt: 2, note: "The two suffixes." },
    ],
    hitRate: 0.6,
    guide: GUIDES_8.wand_cold_skills_sorcery_desecrate!,
    preview: PREVIEWS.wand_cold_skills_sorcery_desecrate,
  },

  // 3) ilvl-80 Perfect-orb lottery (Belton). hitRate 0.05: the creator hit 6 of 41 bases across four
  //    hit kinds; T1 Spell Damage — the leg priced here — is taken as about a third of those.
  {
    key: "wand_ilvl80_perfect_orb_lottery",
    domain: "weapon",
    label: "Wand · ilvl-80 Perfect-orb lottery (T1 spell damage)",
    base: {
      label: "Normal Dueling Wand, item level exactly 80",
      type: "Dueling Wand",
      rarity: "normal",
      ilvlMin: 80,
      ilvlMax: 80, // the source's choice; 1.0.0 tops the wand spell-damage tier at modifier level 80
      stats: [],
      note: "NORMAL Dueling Wand at item level exactly 80. The creator buys the exceptional 2-socket ones; this search can't filter sockets, so the price is the cheapest ilvl-80 Dueling Wand.",
    },
    result: {
      label: "Magic ilvl-80 Dueling Wand · T1 spell damage",
      type: "Dueling Wand",
      rarity: "magic",
      ilvlMin: 80,
      ilvlMax: 80,
      stats: [{ text: "#% more Spell Damage", min: 52, tier: 1 }],
      note: "Valued from instant-buyout comparables: magic ilvl-80 Dueling Wands with T1 (52–57)% more Spell Damage. Spell crit, +3 spell levels and 30%-quality misses also sell; the EV does not count them.",
    },
    materials: [
      { material: MATS.etcher, qtyPerAttempt: 20, note: "Quality to 20% — worst-case count." },
      { material: MATS.perfectTransmute, qtyPerAttempt: 1, note: "Modifier-level 70 floor (KB §1)." },
      { material: MATS.perfectAug, qtyPerAttempt: 1, note: "Modifier-level 70 floor (KB §1)." },
    ],
    hitRate: 0.05,
    guide: GUIDES_8.wand_ilvl80_perfect_orb_lottery!,
    preview: PREVIEWS.wand_ilvl80_perfect_orb_lottery,
  },

];
