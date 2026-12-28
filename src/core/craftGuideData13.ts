import { MATS } from "./craftMaterials";
import type { CraftGuide, GuideStep } from "./craftRecipes";

/**
 * Guides for the hot armour and jewellery nobody had a recipe for (craftRecipeData12.ts): melee
 * gloves and amulet, caster focus and ring, armour body and boots. Routes and their evidence:
 * docs/research/hot-item-routes.md.
 */

const RESET = "Omen of Light + an Orb of Annulment removes only the desecrated modifier; then a new omen and bone.";
const SMALL_AMULETS = "Skip Absent, Lament, Twisted, Portent, Distorted, Dusk, Gloam, Penumbra and Tenebrous Amulets (they lack 3 + 3 slots).";

const twoSuffixes = (wanted: string): GuideStep => ({
  do: "Omen of Greater Exaltation + Omen of Dextral Exaltation, then a Greater Exalted Orb.",
  why: `Adds two suffixes with one orb. Wanted: ${wanted}.`,
  mats: [MATS.omenGreaterExaltation, MATS.omenDextralExaltation, MATS.greaterExalted],
});

export const GUIDES_13: Record<string, CraftGuide> = {
  gloves_melee_plus2_life: {
    goal: "Rare melee gloves: +2 to Level of all Melee Skills, 100+ maximum Life and flat Physical Damage to Attacks. All three are certain.",
    shopping:
      "MAGIC gloves, ilvl 65+, with BOTH +2 to Level of all Melee Skills and flat Physical Damage to Attacks (10-15 to 18-26 or better). No Life on it, the essence adds that. Massive, Vaal and Ornate Mitts are the ones people wear.",
    marketCheck: "Price rare gloves with +2 Melee Skills, 100+ Life and flat Physical first, then the magic base: it carries most of the cost.",
    phases: [
      {
        title: "Life",
        steps: [
          {
            do: "Greater Essence of the Body on the magic gloves.",
            why: "Makes them Rare, keeps both modifiers and adds '+(100-119) to maximum Life'.",
            mats: [MATS.greaterEssenceTheBody],
            check: "+2 Melee, flat Physical and crafted Life.",
          },
        ],
      },
      {
        title: "Suffixes",
        steps: [twoSuffixes("two resistances, or attack speed")],
      },
      {
        title: "Third prefix",
        steps: [
          {
            do: "Omen of Sinistral Necromancy, then a Preserved Rib; reveal at the Well of Souls.",
            why: "Puts one desecrated modifier on the open prefix and lets you choose from three.",
            mats: [MATS.omenSinistralNecromancy, MATS.preservedRib],
            pick: ["Added Fire, Cold or Lightning Damage to Attacks", "% increased Armour"],
            onFail: `Nothing useful: keep it, or reset. ${RESET}`,
            retryFrom: { phase: "Third prefix" },
          },
        ],
      },
    ],
    brick: "The three wanted modifiers are certain. Bad suffixes only lower the price: gloves with two resistances sell for more than gloves without.",
  },

  amulet_melee_plus3_life: {
    goal: "Rare melee amulet: +3 to Level of all Melee Skills and 100+ maximum Life, both certain, with a chance at Spirit.",
    shopping: `MAGIC amulet, ilvl 75+, with +3 to Level of all Melee Skills (modifier level 75) and no Life. ${SMALL_AMULETS}`,
    marketCheck: "Price rare amulets with +3 Melee Skills and 100+ Life first. A version with Spirit sells for much more, but do not count on it.",
    phases: [
      {
        title: "Life",
        steps: [
          {
            do: "Greater Essence of the Body on the magic amulet.",
            why: "Makes it Rare, keeps its modifiers and adds '+(100-119) to maximum Life'.",
            mats: [MATS.greaterEssenceTheBody],
            check: "+3 Melee and crafted Life.",
          },
        ],
      },
      { title: "Suffixes", steps: [twoSuffixes("resistances, Strength, Critical Damage Bonus")] },
      {
        title: "Spirit try",
        steps: [
          {
            do: "Omen of Sinistral Necromancy, then a Preserved Collarbone; reveal at the Well of Souls.",
            why: "Puts one desecrated modifier on an open prefix and lets you choose from three. Spirit is the jackpot.",
            mats: [MATS.omenSinistralNecromancy, MATS.preservedCollarbone],
            pick: ["Spirit", "% increased maximum Life", "% increased Rarity of Items found"],
            onFail: "No Spirit is the normal result. Take the best of the three and sell: chasing Spirit with resets usually costs more than it returns.",
          },
        ],
      },
    ],
    brick: "+3 and Life are certain, so there is no brick. List it against +3 Melee amulets with Life.",
  },

  focus_spell_transcendent: {
    goal: "Rare caster focus: +1 to Level of all Spell Skills, 26%+ cast speed with extra Cold damage, 150+ Energy Shield.",
    shopping:
      "MAGIC Tasalian or Sacred Focus, ilvl 75+, with +1 to Level of all Spell Skills and one suffix you do not need. No cast speed on it.",
    marketCheck: "Price rare foci with +1 Spell Skills, 26%+ cast speed and 150+ Energy Shield first, then the base.",
    phases: [
      {
        title: "Make it rare",
        steps: [
          {
            do: "No suffix on the focus? Use an Orb of Augmentation first. Then a Greater Regal Orb.",
            why: "Makes it Rare and adds one random modifier.",
            mats: [MATS.aug, MATS.greaterRegal],
            warning: "If either orb adds cast speed, stop there and use another base: it can block the alloy's cast speed. After the Augmentation, look before you use the Regal.",
            check: "+1 Spell Skills and at least one suffix without cast speed.",
          },
        ],
      },
      {
        title: "Cast speed",
        steps: [
          {
            do: "Omen of Dextral Crystallisation, then a Transcendent Alloy.",
            why: "Removes a suffix and adds '(26-31)% increased Cast Speed' together with extra Cold damage. The omen keeps +1 Spell Skills safe.",
            mats: [MATS.omenDextralCrystallisation, MATS.transcendentAlloy],
            check: "+1 Spell Skills and crafted cast speed.",
          },
        ],
      },
      {
        title: "Energy Shield",
        steps: [
          {
            do: "Omen of Sinistral Necromancy, then a Preserved Rib; reveal at the Well of Souls.",
            why: "Puts one desecrated modifier on an open prefix and lets you choose from three.",
            mats: [MATS.omenSinistralNecromancy, MATS.preservedRib],
            pick: ["% increased Energy Shield: 38% or more on a Tasalian Focus, 55% or more on a Sacred Focus", "flat maximum Energy Shield: +34 or more on a Tasalian Focus, +44 or more on a Sacred Focus"],
            onFail: `No Energy Shield, or a low roll: sell it as it is, or reset. ${RESET}`,
            retryFrom: { phase: "Energy Shield" },
          },
        ],
      },
      {
        title: "Finish",
        steps: [
          {
            do: "Omen of Greater Exaltation, then a Greater Exalted Orb.",
            why: "Adds two modifiers with one orb. Wanted: critical hit chance for spells, Energy Shield, a resistance.",
            mats: [MATS.omenGreaterExaltation, MATS.greaterExalted],
          },
          { do: "Armourer's Scraps to 20% quality.", why: "Quality raises the Energy Shield.", mats: [MATS.scrap] },
        ],
      },
    ],
    brick: "+1 and cast speed stay whatever the reveal gives. Under 150 Energy Shield it is still a caster focus, only cheaper.",
  },

  ring_mana_cast_speed: {
    goal: "Rare caster ring: 150+ maximum Mana, 17%+ cast speed and 15%+ rarity. All three are certain.",
    shopping:
      "MAGIC ring, ilvl 70+, with BOTH 150+ maximum Mana (modifier level 70) and 17%+ cast speed. The base type is your choice: Gold, Pearl, Mnemonic and Prismatic Rings are the ones people wear. Skip Dusk, Gloam, Penumbra and Tenebrous Rings (they do not have 3 + 3 slots).",
    marketCheck: "Check that magic rings with both modifiers are on sale at all, then price the finished ring. The base carries most of the cost.",
    phases: [
      {
        title: "Third modifier",
        steps: [
          {
            do: "Greater Essence of Opulence on the magic ring.",
            why: "Makes it Rare, keeps both modifiers and adds '(15-18)% increased Rarity of Items found' as a suffix.",
            mats: [MATS.greaterEssenceOpulence],
            check: "Mana, cast speed and crafted rarity.",
          },
        ],
      },
      {
        title: "Second prefix",
        steps: [
          {
            do: "Omen of Sinistral Necromancy, then a Preserved Collarbone; reveal at the Well of Souls.",
            why: "Puts one desecrated modifier on an open prefix and lets you choose from three.",
            mats: [MATS.omenSinistralNecromancy, MATS.preservedCollarbone],
            pick: ["% increased Rarity of Items found", "maximum Life", "% increased Fire, Cold, Lightning or Chaos Damage"],
            onFail: `Nothing useful: keep it, or reset. ${RESET}`,
            retryFrom: { phase: "Second prefix" },
          },
        ],
      },
      {
        title: "Finish",
        steps: [
          {
            do: "Omen of Greater Exaltation, then a Greater Exalted Orb.",
            why: "One prefix and one suffix are open, so one orb fills both. Wanted: a resistance and Life.",
            mats: [MATS.omenGreaterExaltation, MATS.greaterExalted],
            check: "Three prefixes, three suffixes.",
          },
        ],
      },
    ],
    brick: "The three wanted modifiers are certain. The rest only moves the price.",
  },

  armour_ar_life: {
    goal: "Rare Armour body armour: 180+ maximum Life, crafted % Armour and a second Armour prefix, 1400+ Armour.",
    shopping:
      "MAGIC Warlord Cuirass, Abyssal Cuirass or Ornate Plate, ilvl 75+, with 180+ maximum Life (modifier level 70) and no % Armour. A suffix that applies Armour to Elemental Damage is worth paying for.",
    marketCheck: "Price rare body armours with 180+ Life and 1400+ Armour first, then the base with Life.",
    phases: [
      {
        title: "% Armour",
        steps: [
          {
            do: "Greater Essence of Enhancement on the magic body armour.",
            why: "Makes it Rare, keeps its modifiers and adds '(68-79)% increased Armour'.",
            mats: [MATS.greaterEssenceEnhancement],
            check: "Life and crafted % Armour, one prefix still open.",
          },
        ],
      },
      {
        title: "Second Armour prefix",
        steps: [
          {
            do: "Omen of Sinistral Necromancy, then an Ancient Rib; reveal at the Well of Souls.",
            why: "Puts one desecrated modifier on the last prefix. Ancient bones offer no modifier below level 40.",
            mats: [MATS.omenSinistralNecromancy, MATS.ancientRib],
            pick: ["flat Armour", "% increased Armour with flat Armour", "33% or more increased Armour with maximum Life", "Spirit (sells on its own, but stays under 1400 Armour)"],
            onFail: `No Armour and no Spirit: sell it as it is, or reset. ${RESET}`,
            retryFrom: { phase: "Second Armour prefix" },
          },
        ],
      },
      {
        title: "Finish",
        steps: [
          twoSuffixes("resistances, Armour applied to Elemental Damage"),
          {
            do: "Armourer's Scraps to 20% quality, two Artificer's Orbs and two Greater Iron Runes.",
            why: "The 1400+ Armour counts these in.",
            mats: [MATS.scrap, MATS.artificers, MATS.greaterIronRune],
          },
        ],
      },
    ],
    brick: "Without a second Armour prefix it stays around 1200 Armour with Life (an Abyssal Cuirass around 1400). List it for its Life and resistances.",
  },

  boots_ar_ms35: {
    goal: "Rare Armour boots: 35% movement speed and 100+ maximum Life, both certain, with 500+ Armour.",
    shopping:
      "MAGIC Tasalian, Vaal or Ornate Greaves, ilvl 82+, with 35% movement speed (modifier level 82) and no Life. A resistance suffix on them is a bonus.",
    marketCheck: "Price rare Armour boots with 35% movement speed, 100+ Life and 500+ Armour first, then the base.",
    phases: [
      {
        title: "Life",
        steps: [
          {
            do: "Greater Essence of the Body on the magic boots.",
            why: "Makes them Rare, keeps their modifiers and adds '+(100-119) to maximum Life'.",
            mats: [MATS.greaterEssenceTheBody],
            check: "35% movement speed and crafted Life, one prefix still open.",
          },
        ],
      },
      {
        title: "Armour prefix",
        steps: [
          {
            do: "Omen of Sinistral Necromancy, then an Ancient Rib; reveal at the Well of Souls.",
            why: "Puts one desecrated modifier on the last prefix. Ancient bones offer no modifier below level 40.",
            mats: [MATS.omenSinistralNecromancy, MATS.ancientRib],
            pick: ["% increased Armour", "flat Armour"],
            onFail: `No Armour: sell them as they are, or reset. ${RESET}`,
            retryFrom: { phase: "Armour prefix" },
          },
        ],
      },
      {
        title: "Finish",
        steps: [
          twoSuffixes("two resistances"),
          {
            do: "Armourer's Scraps to 20% quality, an Artificer's Orb and a Greater Iron Rune.",
            why: "The 500+ Armour counts these in.",
            mats: [MATS.scrap, MATS.artificers, MATS.greaterIronRune],
          },
        ],
      },
    ],
    brick: "35% movement speed and Life stay whatever the reveal gives, and that alone sells. The Armour only moves the price.",
  },
};
