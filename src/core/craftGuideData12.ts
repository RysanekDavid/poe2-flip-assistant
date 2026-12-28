import { MATS } from "./craftMaterials";
import type { CraftGuide, GuidePhase, GuideStep } from "./craftRecipes";

/**
 * Guides for the hot weapons nobody had a recipe for (craftRecipeData11.ts): two-hand sword,
 * crossbow, dagger, staff and sceptre. Routes and their evidence: docs/research/hot-item-routes.md.
 */

const RESET = "Omen of Light + an Orb of Annulment removes only the desecrated modifier; then a new omen and bone.";

const twoSuffixes = (wanted: string, check = "Three prefixes, three suffixes."): GuideStep => ({
  do: "Omen of Greater Exaltation, then a Greater Exalted Orb.",
  why: `Adds two modifiers with one orb. The three prefixes are full, so both land as suffixes. Wanted: ${wanted}.`,
  mats: [MATS.omenGreaterExaltation, MATS.greaterExalted],
  check,
});

/** Abrasion + Battle on a bought % Physical base: the same route on every two-handed attack weapon. */
interface AttackLevelsText {
  item: string;
  blocked: string; // the suffix that shares a modifier group with +3 Attack Skills
  goal: string;
  shopping: string;
  marketCheck: string;
  pick: string[];
  suffixes: string;
  brick: string;
}

const flatPhysical = (item: string, blocked: string): GuidePhase => ({
  title: "Flat physical",
  steps: [
    {
      do: `No suffix on the ${item}? Use an Orb of Augmentation first. Then a Greater Essence of Abrasion.`,
      why: "The essence makes it Rare, keeps both modifiers and adds 'Adds (21-32) to (36-54) Physical Damage'. The one junk suffix is needed two steps later.",
      mats: [MATS.aug, MATS.greaterEssenceAbrasion],
      warning: `If the Augmentation adds ${blocked}, stop before the essence and use another base: it can block +3 Attack Skills.`,
      check: "Two prefixes (% Physical, flat Physical) and exactly one suffix.",
    },
  ],
});

const PLUS_THREE: GuidePhase = {
  title: "+3 Attack Skills",
  steps: [
    {
      do: "Two Artificer's Orbs, then Astrid's Creativity in one socket.",
      why: "Abrasion already holds the one crafted modifier. Astrid's Creativity allows a second.",
      mats: [MATS.artificers, MATS.astridsCreativity],
      warning: "It cannot be taken out again, and a character can wear only one item with it.",
    },
    {
      do: "Omen of Dextral Crystallisation, then a Perfect Essence of Battle.",
      why: "Removes a suffix and adds '+3 to Level of all Attack Skills'. The junk suffix is the only one, so nothing you want can be lost.",
      mats: [MATS.omenDextralCrystallisation, MATS.perfectEssenceBattle],
      warning: "Do this before you add any other suffix.",
      check: "Crafted +3 Attack Skills is the only suffix.",
    },
  ],
};

const thirdPrefix = (pick: string[]): GuidePhase => ({
  title: "Third prefix",
  steps: [
    {
      do: "Omen of Sinistral Necromancy, then an Ancient Jawbone; reveal at the Well of Souls.",
      why: "Puts one desecrated modifier on the open prefix and lets you choose from three. Ancient bones offer no modifier below level 40.",
      mats: [MATS.omenSinistralNecromancy, MATS.ancientJawbone],
      pick,
      onFail: `Nothing useful: keep it, or reset. ${RESET}`,
      retryFrom: { phase: "Third prefix" },
    },
  ],
});

const weaponFinish = (suffixes: string): GuidePhase => ({
  title: "Finish",
  steps: [
    twoSuffixes(suffixes),
    {
      do: "Blacksmith's Whetstones to 20% quality, a Greater Iron Rune in the second socket, then a Masterwork Rune on it.",
      why: "The Masterwork Rune turns it into a Perfect Iron Rune.",
      mats: [MATS.whetstone, MATS.greaterIronRune, MATS.masterworkRune],
    },
  ],
});

const attackLevels = ({ item, blocked, pick, suffixes, ...text }: AttackLevelsText): CraftGuide => ({
  ...text,
  phases: [flatPhysical(item, blocked), PLUS_THREE, thirdPrefix(pick), weaponFinish(suffixes)],
});

export const GUIDES_12: Record<string, CraftGuide> = {
  sword_2h_phys_attack_levels: attackLevels({
    item: "sword",
    blocked: "+ to Level of all Melee Skills",
    goal: "Rare two-hand sword: 155%+ increased Physical Damage, crafted flat Physical and +3 to Level of all Attack Skills, 500+ physical DPS.",
    shopping:
      "MAGIC Greatsword, ilvl 75+, with (155–169)% increased Physical Damage. Any suffix except + to Level of all Melee Skills is fine, it gets replaced. Not corrupted. The 170-179% tier needs ilvl 82 and costs more.",
    marketCheck: "Price rare two-hand swords with 500+ physical DPS and +3 Attack Skills first. The base and Astrid's Creativity are the big costs.",
    pick: ["% increased Physical Damage with Accuracy", "Added Cold, Fire or Lightning Damage"],
    suffixes: "attack speed, then critical hit chance",
    brick: "The two damage prefixes and +3 are certain, so there is no brick, only a weaker third prefix and weaker suffixes. List it on its physical DPS.",
  }),

  crossbow_phys_attack_levels: attackLevels({
    item: "crossbow",
    blocked: "+ to Level of all Projectile Skills",
    goal: "Rare physical crossbow: 155%+ increased Physical Damage, crafted flat Physical and +3 to Level of all Attack Skills, 480+ physical DPS.",
    shopping:
      "MAGIC Siege Crossbow (grenades: its implicit fires one more) or Gemini Crossbow (higher base damage), ilvl 75+, with (155–169)% increased Physical Damage. Any suffix except + to Level of all Projectile Skills is fine, it gets replaced. Not corrupted.",
    marketCheck: "Price rare crossbows with 480+ physical DPS and +3 Attack Skills first. The base and Astrid's Creativity are the big costs.",
    pick: ["Added Fire Damage", "% increased Physical Damage with Accuracy", "% increased Elemental Damage with Attacks"],
    suffixes: "attack speed, then critical hit chance",
    brick: "The two damage prefixes and +3 are certain, so there is no brick, only a weaker third prefix and weaker suffixes. List it on its physical DPS.",
  }),

  dagger_phys_haste: {
    goal: "Rare physical dagger: 155%+ increased Physical Damage, crafted attack speed and a second physical prefix, 320+ physical DPS.",
    shopping:
      "MAGIC dagger, ilvl 75+, with (155–169)% increased Physical Damage and no attack speed. Plate Piercer or Storm Dagger: weaker bases miss the DPS. A critical hit chance suffix on it is a bonus worth paying for.",
    marketCheck: "Price rare daggers with 23%+ attack speed and 320+ physical DPS first, then the base.",
    phases: [
      {
        title: "Attack speed",
        steps: [
          {
            do: "Greater Essence of Haste on the magic dagger.",
            why: "Makes it Rare, keeps its modifiers and adds '(23-25)% increased Attack Speed'.",
            mats: [MATS.greaterEssenceHaste],
            warning: "Refused if the dagger already has attack speed.",
            check: "% Physical and crafted attack speed.",
          },
        ],
      },
      {
        title: "Second physical prefix",
        steps: [
          {
            do: "Omen of Sinistral Necromancy, then an Ancient Jawbone; reveal at the Well of Souls.",
            why: "The reveal lets you choose one of three prefixes. This decides what the dagger is worth.",
            mats: [MATS.omenSinistralNecromancy, MATS.ancientJawbone],
            pick: ["Adds flat Physical Damage", "55% or more increased Physical Damage with Accuracy"],
            onFail: `Neither one offered: sell it as it is, or reset. ${RESET}`,
            retryFrom: { phase: "Second physical prefix" },
          },
        ],
      },
      {
        title: "Finish",
        steps: [
          {
            do: "Omen of Greater Exaltation, then a Greater Exalted Orb.",
            why: "Adds two modifiers with one orb. Wanted: critical hit chance, Critical Damage Bonus, another damage prefix.",
            mats: [MATS.omenGreaterExaltation, MATS.greaterExalted],
          },
          {
            do: "Blacksmith's Whetstones to 20% quality, an Artificer's Orb and a Greater Iron Rune.",
            mats: [MATS.whetstone, MATS.artificers, MATS.greaterIronRune],
          },
        ],
      },
    ],
    brick: "Without a second physical prefix a Plate Piercer stays around 270 physical DPS, a Storm Dagger around 350. List it for its attack speed and critical suffixes, or reset the reveal while that costs less than a new base.",
  },

  staff_spell_transcendent: {
    goal: "Rare caster staff: +4 to Level of all Spell Skills, 67%+ more Spell Damage, 39%+ cast speed and extra Cold damage. All of it is certain.",
    shopping:
      "MAGIC staff, ilvl 78+, with +4 to Level of all Spell Skills (modifier level 78) and no cast speed. Any other suffix is fine, it gets replaced. Pick the base type by the skill it grants. Not corrupted.",
    marketCheck: "Price rare staves with +4 Spell Skills and 39%+ cast speed first. The +4 base and Astrid's Creativity are the big costs.",
    phases: [
      {
        title: "Spell damage",
        steps: [
          {
            do: "No suffix on the staff? Use an Orb of Augmentation first. Then a Greater Essence of Sorcery.",
            why: "The essence makes it Rare, keeps both modifiers and adds '(67-76)% more Spell Damage'. The one junk suffix is needed two steps later.",
            mats: [MATS.aug, MATS.greaterEssenceSorcery],
            warning: "If the Augmentation adds cast speed, stop before the essence and use another base: it can block the alloy's cast speed.",
            check: "+4 Spell Skills, more Spell Damage and exactly one suffix.",
          },
        ],
      },
      {
        title: "Cast speed",
        steps: [
          {
            do: "An Artificer's Orb, then Astrid's Creativity in the socket.",
            why: "Sorcery already holds the one crafted modifier. Astrid's Creativity allows a second.",
            mats: [MATS.artificers, MATS.astridsCreativity],
            warning: "It cannot be taken out again, and a character can wear only one item with it.",
          },
          {
            do: "Omen of Dextral Crystallisation, then a Transcendent Alloy.",
            why: "Removes a suffix and adds '(39-47)% increased Cast Speed' together with extra Cold damage. The junk suffix is the only one, so nothing you want can be lost.",
            mats: [MATS.omenDextralCrystallisation, MATS.transcendentAlloy],
            warning: "Do this before you add any other suffix.",
            check: "The cast speed and Cold modifier is the only suffix.",
          },
        ],
      },
      {
        title: "Third prefix",
        steps: [
          {
            do: "Omen of Sinistral Necromancy, then a Preserved Jawbone; reveal at the Well of Souls.",
            why: "Puts one desecrated modifier on the open prefix and lets you choose from three.",
            mats: [MATS.omenSinistralNecromancy, MATS.preservedJawbone],
            pick: ["Damage as Extra Chaos, Cold, Fire or Lightning Damage", "maximum Mana"],
            onFail: `Nothing useful: keep it, or reset. ${RESET}`,
            retryFrom: { phase: "Third prefix" },
          },
        ],
      },
      { title: "Finish", steps: [twoSuffixes("critical hit chance for spells, Critical Spell Damage Bonus")] },
    ],
    brick: "All three wanted modifiers are certain. Only the third prefix and the last two suffixes are luck, so there is always something to sell.",
  },

  sceptre_minion_allies_spirit: {
    goal: "Rare minion sceptre: +4 to Level of all Minion Skills, 75%+ increased damage for allies and 45%+ increased Spirit.",
    shopping:
      "MAGIC sceptre, ilvl 78+ (82+ opens the top Spirit tier), with +4 to Level of all Minion Skills (modifier level 78). Pick the base type by the skill it grants. Not corrupted.",
    marketCheck: "Price rare sceptres with +4 Minion Skills, 75%+ ally damage and 45%+ Spirit first. The +4 base is the big cost.",
    phases: [
      {
        title: "Ally damage",
        steps: [
          {
            do: "Greater Essence of Command on the magic sceptre.",
            why: "Makes it Rare, keeps its modifiers and adds 'Allies in your Presence deal (75-89)% increased Damage'.",
            mats: [MATS.greaterEssenceCommand],
            check: "+4 Minion Skills and ally damage, one prefix still open.",
          },
        ],
      },
      {
        title: "Spirit",
        steps: [
          {
            do: "Omen of Abyssal Echoes + Omen of Sinistral Necromancy, then an Ancient Jawbone; reveal at the Well of Souls.",
            why: "Puts one desecrated modifier on the last prefix. Echoes lets you reroll the three options once.",
            mats: [MATS.omenAbyssalEchoes, MATS.omenSinistralNecromancy, MATS.ancientJawbone],
            pick: ["45% or more increased Spirit", "% increased Spirit with maximum Mana"],
            onFail: `No Spirit: sell it as it is, or reset. ${RESET}`,
            retryFrom: { phase: "Spirit" },
          },
        ],
      },
      { title: "Finish", steps: [twoSuffixes("attack or cast speed, critical hit chance or Elemental Resistances for allies", "Three prefixes. Three suffixes if the base came with one, otherwise two.")] },
    ],
    brick: "Without Spirit it is still a +4 sceptre with ally damage. Sell it, unless a reset costs clearly less than the Spirit adds.",
  },
};
