/**
 * Single source of truth for craft-material identity. Every `id` is the poe.ninja item id
 * (kebab-case, verified live against the DB / ninja endpoint) so the margin engine can price
 * a material straight from the shared price_snapshots pipeline — no per-recipe id guessing.
 *
 * Naming traps that bit us live (kept as regression notes): British spellings —
 * "Catalysing", "Crystallisation"; omens are "…of the Liege" not "…of Liege"; the Delirium
 * "Contempt" liquid only exists as a Potent/Ancient-Potent tier, no plain "Liquid Contempt".
 */
export type MaterialGroup = "omen" | "essence" | "catalyst" | "bone" | "currency" | "delirium" | "rune";

export interface CraftMaterial {
  id: string; // poe.ninja item id (matches price_snapshots.item_id)
  label: string; // display name
  group: MaterialGroup;
}

// Grouped so the UI can render sections and the engine knows which ninja category feeds each.
export const MATS = {
  // --- omens (ninja category "Ritual") ---
  omenPutrefaction: { id: "omen-of-putrefaction", label: "Omen of Putrefaction", group: "omen" },
  omenCatalysingExaltation: { id: "omen-of-catalysing-exaltation", label: "Omen of Catalysing Exaltation", group: "omen" },
  omenTheLiege: { id: "omen-of-the-liege", label: "Omen of the Liege", group: "omen" },
  // Ulaman twin of the Liege: "guarantee a random Ulaman modifier" on a Weapon/Jewellery desecration.
  omenTheSovereign: { id: "omen-of-the-sovereign", label: "Omen of the Sovereign", group: "omen" },
  // Kurgal twin: "guarantee a random Kurgal modifier" (poe2db item text, NoteCode omen-of-the-blackblooded).
  omenTheBlackblooded: { id: "omen-of-the-blackblooded", label: "Omen of the Blackblooded", group: "omen" },
  omenDextralCrystallisation: { id: "omen-of-dextral-crystallisation", label: "Omen of Dextral Crystallisation", group: "omen" },
  omenSinistralCrystallisation: { id: "omen-of-sinistral-crystallisation", label: "Omen of Sinistral Crystallisation", group: "omen" },
  omenGreaterExaltation: { id: "omen-of-greater-exaltation", label: "Omen of Greater Exaltation", group: "omen" },
  omenDextralExaltation: { id: "omen-of-dextral-exaltation", label: "Omen of Dextral Exaltation", group: "omen" },
  omenSinistralExaltation: { id: "omen-of-sinistral-exaltation", label: "Omen of Sinistral Exaltation", group: "omen" },
  omenDextralAnnulment: { id: "omen-of-dextral-annulment", label: "Omen of Dextral Annulment", group: "omen" },
  omenWhittling: { id: "omen-of-whittling", label: "Omen of Whittling", group: "omen" },
  omenSinistralNecromancy: { id: "omen-of-sinistral-necromancy", label: "Omen of Sinistral Necromancy", group: "omen" },
  omenDextralNecromancy: { id: "omen-of-dextral-necromancy", label: "Omen of Dextral Necromancy", group: "omen" },
  omenAbyssalEchoes: { id: "omen-of-abyssal-echoes", label: "Omen of Abyssal Echoes", group: "omen" },
  omenSinistralErasure: { id: "omen-of-sinistral-erasure", label: "Omen of Sinistral Erasure", group: "omen" },
  omenDextralErasure: { id: "omen-of-dextral-erasure", label: "Omen of Dextral Erasure", group: "omen" },
  omenLight: { id: "omen-of-light", label: "Omen of Light", group: "omen" },
  omenSinistralAnnulment: { id: "omen-of-sinistral-annulment", label: "Omen of Sinistral Annulment", group: "omen" },
  // "your next Divine Orb used on a Rare item will Sanctify it" (item text) — the optional end gamble.
  omenSanctification: { id: "omen-of-sanctification", label: "Omen of Sanctification", group: "omen" },

  // --- abyssal bones + gazes (ninja category "Abyss") ---
  preservedCranium: { id: "preserved-cranium", label: "Preserved Cranium", group: "bone" },
  preservedJawbone: { id: "preserved-jawbone", label: "Preserved Jawbone", group: "bone" },
  ancientJawbone: { id: "ancient-jawbone", label: "Ancient Jawbone", group: "bone" },
  preservedCollarbone: { id: "preserved-collarbone", label: "Preserved Collarbone", group: "bone" },
  gnawedJawbone: { id: "gnawed-jawbone", label: "Gnawed Jawbone", group: "bone" },
  gnawedCollarbone: { id: "gnawed-collarbone", label: "Gnawed Collarbone", group: "bone" },
  ancientCollarbone: { id: "ancient-collarbone", label: "Ancient Collarbone", group: "bone" },
  amanamusGaze: { id: "amanamus-gaze", label: "Amanamu's Gaze", group: "bone" },
  ancientRib: { id: "ancient-rib", label: "Ancient Rib", group: "bone" },
  gnawedRib: { id: "gnawed-rib", label: "Gnawed Rib", group: "bone" },
  preservedRib: { id: "preserved-rib", label: "Preserved Rib", group: "bone" },

  // --- catalysts (ninja category "Breach") ---
  adaptiveCatalyst: { id: "adaptive-catalyst", label: "Adaptive Catalyst", group: "catalyst" },
  refinedAdaptiveCatalyst: { id: "refined-adaptive-catalyst", label: "Refined Adaptive Catalyst", group: "catalyst" },
  tulsCatalyst: { id: "tuls-catalyst", label: "Tul's Catalyst", group: "catalyst" },
  // Fire (Xoph's) / Lightning (Esh's) — bias an exalt toward these resistance rolls.
  xophsCatalyst: { id: "xophs-catalyst", label: "Xoph's Catalyst", group: "catalyst" },
  eshsCatalyst: { id: "eshs-catalyst", label: "Esh's Catalyst", group: "catalyst" },
  // Caster tag — RePoE gives "+# to Level of all Spell Skills" the implicit tags caster + gem.
  sibilantCatalyst: { id: "sibilant-catalyst", label: "Sibilant Catalyst", group: "catalyst" },
  // Physical tag — the prismatic ring's Catalysing slam fishes flat phys to Attacks with it.
  uulNetolsCatalyst: { id: "uul-netols-catalyst", label: "Uul-Netol's Catalyst", group: "catalyst" },
  // Attack tag: "Adds quality that enhances Attack modifiers on a ring or amulet" (item text).
  reaverCatalyst: { id: "reaver-catalyst", label: "Reaver Catalyst", group: "catalyst" },

  // --- essences (ninja category "Essences") ---
  greaterEssenceAbrasion: { id: "greater-essence-of-abrasion", label: "Greater Essence of Abrasion", group: "essence" },
  perfectEssenceAbrasion: { id: "perfect-essence-of-abrasion", label: "Perfect Essence of Abrasion", group: "essence" },
  greaterEssenceHaste: { id: "greater-essence-of-haste", label: "Greater Essence of Haste", group: "essence" },
  greaterEssenceBattle: { id: "greater-essence-of-battle", label: "Greater Essence of Battle", group: "essence" },
  greaterEssenceTheBody: { id: "greater-essence-of-the-body", label: "Greater Essence of the Body", group: "essence" },
  greaterEssenceSeeking: { id: "greater-essence-of-seeking", label: "Greater Essence of Seeking", group: "essence" },
  greaterEssenceOpulence: { id: "greater-essence-of-opulence", label: "Greater Essence of Opulence", group: "essence" },
  greaterEssenceInsulation: { id: "greater-essence-of-insulation", label: "Greater Essence of Insulation", group: "essence" },
  perfectEssenceEnhancement: { id: "perfect-essence-of-enhancement", label: "Perfect Essence of Enhancement", group: "essence" },
  // poe2db: armour/belt/jewellery "+(16—19)% to Chaos Resistance" suffix (RePoE CurrencyGreaterEssenceChaos)
  greaterEssenceRuin: { id: "greater-essence-of-ruin", label: "Greater Essence of Ruin", group: "essence" },
  // poe2db: armour/belt/jewellery "+(31—35)% to Cold Resistance" suffix (RePoE CurrencyGreaterEssenceColdResist)
  greaterEssenceThawing: { id: "greater-essence-of-thawing", label: "Greater Essence of Thawing", group: "essence" },
  // poe2db: two-hand weapons incl. quarterstaves "Adds (51—64) to (77—98) Fire Damage" prefix (RePoE CurrencyGreaterEssenceFire)
  greaterEssenceFlames: { id: "greater-essence-of-flames", label: "Greater Essence of Flames", group: "essence" },
  // poe2db: "(68—79)% increased Armour, Evasion and Energy Shield" prefix on helmets/body armours/…
  greaterEssenceEnhancement: { id: "greater-essence-of-enhancement", label: "Greater Essence of Enhancement", group: "essence" },
  // poe2db: ring "(4—6)% increased maximum Mana" (RePoE EssenceIncreasedManaPercent1, a PREFIX)
  perfectEssenceMind: { id: "perfect-essence-of-the-mind", label: "Perfect Essence of the Mind", group: "essence" },
  // Base tier only on the exchange — no Greater/Perfect "Hysteria" (the +2-projectile gloves suffix 50/50).
  essenceOfHysteria: { id: "essence-of-hysteria", label: "Essence of Hysteria", group: "essence" },
  // Converts an existing mod into a "Mark of the Abyssal Lord" that a Jawbone turns into a Desecrated slot.
  essenceOfTheAbyss: { id: "essence-of-the-abyss", label: "Essence of the Abyss", group: "essence" },
  // Replaces a designated mod with the breach quality mod (the attack-ring craft's whittle shuttle).
  essenceOfTheBreach: { id: "essence-of-the-breach", label: "Essence of the Breach", group: "essence" },
  // Caster essence: magic → rare plus increased Spell Damage on wands (prefix).
  greaterEssenceSorcery: { id: "greater-essence-of-sorcery", label: "Greater Essence of Sorcery", group: "essence" },
  // Sceptres: "Allies in your Presence deal (75-89)% increased Damage" prefix.
  greaterEssenceCommand: { id: "greater-essence-of-command", label: "Greater Essence of Command", group: "essence" },
  // Corrupted essence, rare items: on boots "60% increased effect of Socketed Augment Items" (suffix, poe2db).
  essenceOfHorror: { id: "essence-of-horror", label: "Essence of Horror", group: "essence" },
  // Rare items; bows: "+2 to Level of all Attack Skills" suffix (RePoE EssenceAttackSkillLevel1H1).
  perfectEssenceBattle: { id: "perfect-essence-of-battle", label: "Perfect Essence of Battle", group: "essence" },

  // --- currency (ninja category "Currency") ---
  divine: { id: "divine", label: "Divine Orb", group: "currency" },
  exalted: { id: "exalted", label: "Exalted Orb", group: "currency" },
  greaterExalted: { id: "greater-exalted-orb", label: "Greater Exalted Orb", group: "currency" },
  perfectExalted: { id: "perfect-exalted-orb", label: "Perfect Exalted Orb", group: "currency" },
  annul: { id: "annul", label: "Orb of Annulment", group: "currency" },
  fracturing: { id: "fracturing-orb", label: "Fracturing Orb", group: "currency" },
  artificers: { id: "artificers", label: "Artificer's Orb", group: "currency" },
  artificersShard: { id: "artificers-shard", label: "Artificer's Shard", group: "currency" },
  scrap: { id: "scrap", label: "Armourer's Scrap", group: "currency" },
  whetstone: { id: "whetstone", label: "Blacksmith's Whetstone", group: "currency" },
  chaos: { id: "chaos", label: "Chaos Orb", group: "currency" },
  greaterChaos: { id: "greater-chaos-orb", label: "Greater Chaos Orb", group: "currency" },
  perfectChaos: { id: "perfect-chaos-orb", label: "Perfect Chaos Orb", group: "currency" },
  regal: { id: "regal", label: "Regal Orb", group: "currency" },
  greaterRegal: { id: "greater-regal-orb", label: "Greater Regal Orb", group: "currency" },
  perfectRegal: { id: "perfect-regal-orb", label: "Perfect Regal Orb", group: "currency" },
  alch: { id: "alch", label: "Orb of Alchemy", group: "currency" },
  aug: { id: "aug", label: "Orb of Augmentation", group: "currency" },
  greaterAug: { id: "greater-orb-of-augmentation", label: "Greater Orb of Augmentation", group: "currency" },
  perfectAug: { id: "perfect-orb-of-augmentation", label: "Perfect Orb of Augmentation", group: "currency" },
  transmute: { id: "transmute", label: "Orb of Transmutation", group: "currency" },
  greaterTransmute: { id: "greater-orb-of-transmutation", label: "Greater Orb of Transmutation", group: "currency" },
  perfectTransmute: { id: "perfect-orb-of-transmutation", label: "Perfect Orb of Transmutation", group: "currency" },
  vaal: { id: "vaal", label: "Vaal Orb", group: "currency" },
  vaalCultivation: { id: "vaal-cultivation-orb", label: "Vaal Cultivation Orb", group: "currency" },
  chance: { id: "chance", label: "Orb of Chance", group: "currency" },
  // Force-converts a prefix into the alloy's guaranteed near-min-tier mod (e.g. cast speed) under a
  // Crystallisation omen. Ninja lists it under "Verisium", priced through the same snapshot pipeline.
  transcendentAlloy: { id: "transcendent-alloy", label: "Transcendent Alloy", group: "currency" },
  // Wand Celestial = "+(142—188) to maximum Mana and +1 to Level of all Spell Skills" (prefix); wand
  // Transcendent = "(26—31)% increased Cast Speed" + "(7—11)% Elemental Damage as Extra Cold" (suffix) — fact-check 2026-10-01.
  celestialAlloy: { id: "celestial-alloy", label: "Celestial Alloy", group: "currency" },
  // Rings: "(7—9)% increased Attack Speed" (suffix); boots Mystic: "+(10—15) to Spirit" (suffix).
  swiftAlloy: { id: "swift-alloy", label: "Swift Alloy", group: "currency" },
  mysticAlloy: { id: "mystic-alloy", label: "Mystic Alloy", group: "currency" },
  // Planner alloys (poe2db, 2026-10-07). Runic: ring "+(37—49) to maximum Runic Ward", amulet
  // "(6—10)% increased maximum Runic Ward", belt "(15—20)% increased Runic Ward Regeneration Rate";
  // Protective: belt "Recover (32—45) Runic Ward when a Charm is used"; Sovereign: ring/amulet/belt
  // "(20—30)% increased Explicit Resistance Modifier magnitudes" — all prefixes. Ids = ninja Verisium.
  runicAlloy: { id: "runic-alloy", label: "Runic Alloy", group: "currency" },
  protectiveAlloy: { id: "protective-alloy", label: "Protective Alloy", group: "currency" },
  sovereignAlloy: { id: "sovereign-alloy", label: "Sovereign Alloy", group: "currency" },
  // Weapon, off-hand and armour alloys (planner/alloyOutcomesGear.ts has what each writes per class).
  adaptiveAlloy: { id: "adaptive-alloy", label: "Adaptive Alloy", group: "currency" },
  cyclonicAlloy: { id: "cyclonic-alloy", label: "Cyclonic Alloy", group: "currency" },
  expansiveAlloy: { id: "expansive-alloy", label: "Expansive Alloy", group: "currency" },
  prismaticAlloy: { id: "prismatic-alloy", label: "Prismatic Alloy", group: "currency" },
  runebindersAlloy: { id: "the-runebinders-alloy", label: "The Runebinder's Alloy", group: "currency" },
  runefathersAlloy: { id: "the-runefathers-alloy", label: "The Runefather's Alloy", group: "currency" },
  // Forgemarks (1.0.0): the Reforging Bench turns each into a random Fractured modifier of level 35+
  // (item text). Auric Gold marks an amulet or ring, Sanguine Iron a weapon or quiver.
  auricGold: { id: "auric-gold", label: "Auric Gold", group: "currency" },
  sanguineIron: { id: "sanguine-iron", label: "Sanguine Iron", group: "currency" },
  chillingFlux: { id: "chilling-flux", label: "Chilling Flux", group: "currency" },
  etcher: { id: "etcher", label: "Arcanist's Etcher", group: "currency" },
  // "exceeding maximum quality by up to 10% with a chance of Corrupting it … Can only be used on items
  // at or above maximum quality" (item text, one per item class).
  vaalArmourersInfuser: { id: "vaal-armourers-infuser", label: "Vaal Armourer's Infuser", group: "currency" },
  vaalArcanistsInfuser: { id: "vaal-arcanists-infuser", label: "Vaal Arcanist's Infuser", group: "currency" },
  vaalBlacksmithsInfuser: { id: "vaal-blacksmiths-infuser", label: "Vaal Blacksmith's Infuser", group: "currency" },
  vaalCatalysingInfuser: { id: "vaal-catalysing-infuser", label: "Vaal Catalysing Infuser", group: "currency" },
  // Rune, any equipment: "Can have 1 additional Crafted Modifier" (RePoE); auto-captioned "Acid's Creativity".
  astridsCreativity: { id: "astrids-creativity", label: "Astrid's Creativity", group: "currency" },

  // --- delirium instills (ninja category "Delirium") ---
  // Potent (non-Ancient) liquids apply ONLY to rare BASIC jewels, Ancient ones ONLY to rare
  // Time-Lost jewels (RePoE descriptions). Potent Contempt = "+1 Suffix/Prefix Modifier allowed",
  // Potent Ferocity = "(40–60)% increased Effect of Suffixes/Prefixes" (poe2db + RePoE, KB §6).
  potentLiquidContempt: { id: "potent-liquid-contempt", label: "Potent Liquid Contempt", group: "delirium" },
  potentLiquidFerocity: { id: "potent-liquid-ferocity", label: "Potent Liquid Ferocity", group: "delirium" },
  ancientPotentLiquidContempt: { id: "ancient-potent-liquid-contempt", label: "Ancient Potent Liquid Contempt", group: "delirium" },
  // Basic jewels only: "Removes a random modifer and Augments a Rare Basic Jewel with a new guaranteed
  // Crafted modifier" (item text); on an Emerald the crafted mod is attack Critical Damage Bonus (poe2db).
  concentratedLiquidFear: { id: "concentrated-liquid-fear", label: "Concentrated Liquid Fear", group: "delirium" },
  // No recipe uses it; Tools → Craft moves prices it as a legal move on Time-Lost jewels.
  ancientPotentLiquidFerocity: { id: "ancient-potent-liquid-ferocity", label: "Ancient Potent Liquid Ferocity", group: "delirium" },

  // --- runes (ninja category "Runes") ---
  // Gloves only: "Can roll Decay modifiers" (RePoE RuneWarpingDecayInfluence); cannot be retrieved or replaced.
  katlasGloom: { id: "katlas-gloom", label: "Katla's Gloom", group: "rune" },
  // Gloves only: "Can roll Marksman modifiers" (RePoE RuneWarpingMarksmanInfluence); cannot be retrieved or replaced.
  kolrsHunt: { id: "kolrs-hunt", label: "Kolr's Hunt", group: "rune" },
  ironRune: { id: "iron-rune", label: "Iron Rune", group: "rune" },
  greaterIronRune: { id: "greater-iron-rune", label: "Greater Iron Rune", group: "rune" },
  perfectIronRune: { id: "perfect-iron-rune", label: "Perfect Iron Rune", group: "rune" },
  // "Place into an Augment Socket containing any tiered Rune to upgrade that Rune" (item text).
  masterworkRune: { id: "masterwork-rune", label: "Masterwork Rune", group: "rune" },
} as const satisfies Record<string, CraftMaterial>;

export type MaterialKey = keyof typeof MATS;

/** Flat list of every registered material — for id-sanity checks and the materials panel. */
export const ALL_MATERIALS: readonly CraftMaterial[] = Object.values(MATS);

/** Group render/order metadata for the materials panel (dark-theme section headings). */
export const MATERIAL_GROUPS: ReadonlyArray<{ group: MaterialGroup; label: string }> = [
  { group: "omen", label: "Omens" },
  { group: "essence", label: "Essences" },
  { group: "catalyst", label: "Catalysts" },
  { group: "bone", label: "Abyssal Bones" },
  { group: "delirium", label: "Delirium Instills" },
  { group: "rune", label: "Runes" },
  { group: "currency", label: "Currency" },
];
