import { MATS } from "./craftMaterials";
import type { CraftGuide } from "./craftRecipes";

/**
 * Guides for the 1.0 Lightning Arrow Deadeye wave (craftRecipeData10.ts): the physical bow
 * (Fubgun) and the +3 projectile Spirit amulet (XTheFarmerX). Routes and their independent check:
 * docs/research/crafts-1.0-routes.md, crafts-1.0-routes-2.md, deadeye-routes-fact-check.md.
 */

const ONE_CREATOR = "Single source: only XTheFarmerX shows this loop; no second tester found.";

export const GUIDES_11: Record<string, CraftGuide> = {
  bow_phys_abrasion_amanamu: {
    goal: "Rare physical bow for a Lightning Arrow Deadeye: 155-169% increased Physical Damage + the essence's flat Physical, +2 to Level of all Attack Skills and an attack speed suffix, 360+ physical DPS.",
    shopping:
      "MAGIC Warmonger, Guardian or Obliterator Bow, ilvl 81+, with (155–169)% increased Physical Damage (modifier level 75; the 170-179% tier needs ilvl 82) and NO suffix. At ilvl 81 an exalted suffix can still be +4 Level of Projectile Skills (RePoE).",
    marketCheck: "Price rare 360+ physical DPS bows with attack speed before buying the base: the creator made one bow and gives only an estimate of its price.",
    phases: [
      {
        title: "Flat physical",
        steps: [
          {
            do: "Greater Essence of Abrasion on the magic bow.",
            why: "Makes it Rare and adds a crafted prefix, 'Adds (16-24) to (28-42) Physical Damage' on bows (poe2db).",
            mats: [MATS.greaterEssenceAbrasion],
            warning: "It takes the bow's one crafted modifier slot.",
            check: "Two prefixes: % Physical and flat Physical.",
          },
        ],
      },
      {
        title: "Two suffixes",
        steps: [
          {
            do: "Omen of Greater Exaltation + Omen of Dextral Exaltation, then one Greater Exalted Orb.",
            why: "Two suffixes from one orb. Wanted: attack speed, critical hit chance or + Level of Projectile Skills.",
            mats: [MATS.omenGreaterExaltation, MATS.omenDextralExaltation, MATS.greaterExalted],
            check: "Two prefixes, two suffixes, one suffix slot still open.",
          },
          {
            do: "Optional, only with no suffix worth keeping: a Perfect Exalted Orb on the last prefix.",
            why: "Accuracy and % elemental damage are both dead on a pure physical bow. Not in the material bill.",
            mats: [MATS.perfectExalted],
            unverified: "The creator's 'about 1 in 9' for a bad result has no modifier weights behind it.",
          },
        ],
      },
      {
        title: "Second crafted modifier",
        steps: [
          {
            do: "Two Artificer's Orbs, then Astrid's Creativity in one socket.",
            why: "The essence holds the crafted slot; Astrid's Creativity: 'Can have 1 additional Crafted Modifiers' (poe2db).",
            mats: [MATS.artificers, MATS.astridsCreativity],
            warning: "Socket-bound: it can never be removed or replaced, and it takes the place of a rune worth about 20% increased Physical Damage. If + Level of Projectile Skills already landed, skip this step and the next.",
            unverified: "That a bow takes two augment sockets rests on older guides only.",
          },
          {
            do: "Omen of Dextral Crystallisation, then a Perfect Essence of Battle.",
            why: "Removes a random modifier and adds the suffix '+2 to Level of all Attack Skills'; Lightning Arrow is an Attack skill. The Dextral omen keeps the removal off your two prefixes.",
            mats: [MATS.omenDextralCrystallisation, MATS.perfectEssenceBattle],
            warning: "It eats one of your two exalted suffixes at random. It shares a modifier group with + Level of Projectile Skills: the bow cannot have both.",
            check: "Crafted +2 Attack Skills, one suffix slot open.",
          },
        ],
      },
      {
        title: "Desecrated suffix",
        steps: [
          {
            do: "Omen of the Liege + Omen of Dextral Necromancy, then a Preserved Jawbone; reveal at the Well of Souls.",
            why: "Guarantees one of three Amanamu bow suffixes: attack speed, pierce, or reservation efficiency (RePoE). The video does not show the bone tier; exilesbase says Preserved.",
            mats: [MATS.omenTheLiege, MATS.omenDextralNecromancy, MATS.preservedJawbone],
            pick: ["(12-18)% increased Attack Speed (also for companions)", "(40-60)% Surpassing chance to Pierce"],
            warning: "A natural attack speed suffix blocks the Amanamu one (same modifier group). With all three suffixes full the bone removes one first — about 1 in 3 to lose the +2 if the pick is even.",
            onFail: "No attack speed: list the bow as it is, or Omen of Light + an Orb of Annulment to remove only the desecrated modifier and repeat this step. If the bone removed the +2 instead, the creator applies Perfect Essence of Battle again and then the bone (about 3 rounds) — the essence can also strip a suffix you wanted.",
            retryFrom: { phase: "Desecrated suffix" },
          },
        ],
      },
      {
        title: "Finish",
        steps: [
          {
            do: "Greater Iron Rune in the second socket, a Masterwork Rune on it (it becomes a Perfect Iron Rune, 20%), then one Divine Orb.",
            mats: [MATS.greaterIronRune, MATS.masterworkRune, MATS.divine],
          },
          {
            do: "Optional, on a dead modifier: Sanguine Iron, then reforge the bow at the Reforging Bench.",
            why: "Replaces the modifier you choose with a Greater Forgemark; the reforge turns it into a random Fractured modifier of level 35 or higher (item text). Not in the material bill.",
            mats: [MATS.sanguineIron],
            warning: "Works once: an item with a Fractured modifier cannot be marked. The new modifier is random and can never be changed.",
          },
        ],
      },
    ],
    brick: "A missed reveal still leaves a bow with both damage prefixes and +2 Attack Skills — list it on its physical DPS.",
  },

  amulet_plus3_spirit_loop: {
    goal: "Rare amulet: +3 to Level of all Projectile Skills + two wanted suffixes + Spirit 43 or higher + two Fractured prefixes of any kind. Pick this when unfractured +3 amulets are cheap; pick 'fractured +3 + chaos Spirit' when a fractured +3 costs little more — it is shorter and needs no Forgemarks.",
    shopping:
      "Rare amulet with +3 to Level of all Projectile Skills as its only suffix (two open), ilvl 75+. NOT fractured, not corrupted, no crafted suffix and no desecrated modifier anywhere, prefix or suffix: an item holds only one. Stellar, Solar, Gold and Jade work; skip Absent, Lament, Twisted, Portent, Distorted, Dusk, Gloam, Penumbra and Tenebrous Amulets (they lack 3 + 3 slots). The loop does not work for +4.",
    marketCheck: "Price +3 Projectile amulets with 43+ Spirit first, and the two Auric Gold. The number of bone rerolls is the swing cost.",
    phases: [
      {
        title: "Fill the amulet",
        steps: [
          {
            do: "Open suffixes: Omen of Greater Exaltation + Omen of Dextral Exaltation, then a Greater Exalted Orb.",
            why: "All three suffixes full leaves only prefix slots for the reforge to fill.",
            mats: [MATS.omenGreaterExaltation, MATS.omenDextralExaltation, MATS.greaterExalted],
            check: "Three suffixes.",
          },
          {
            do: "Fill to three prefixes with Omen of Sinistral Exaltation + Exalted Orbs. Maximum Mana is a good third one.",
            why: "The prefix you keep unmarked blocks its own modifier group, so it cannot come back as a Fractured one.",
            mats: [MATS.omenSinistralExaltation, MATS.exalted],
            check: "Three prefixes, three suffixes.",
          },
        ],
      },
      {
        title: "Fracture two prefixes",
        steps: [
          {
            do: "Auric Gold on the two prefixes you do not keep, then ONE reforge at the Reforging Bench.",
            why: "Auric Gold replaces a chosen modifier with a Greater Forgemark; the reforge turns each mark into a random Fractured modifier of level 35 or higher (item text). Place both marks first: a Fractured item cannot be marked.",
            mats: [MATS.auricGold],
            check: "Two Fractured prefixes, one unfractured prefix. A Fractured Spirit here (always 43+) already finishes the prefixes.",
            unverified: "No source says a marked prefix returns as a prefix; full suffixes make it the only open side.",
          },
        ],
      },
      {
        title: "Spirit loop",
        steps: [
          {
            do: "Omen of Sinistral Necromancy + a Preserved Collarbone, then reveal and look for Spirit 43+. Stop on a hit, or after 25 reveals.",
            why: "Three prefixes are full and two are Fractured, so the bone has one legal target: the unfractured prefix (our reading of the slot rules).",
            mats: [MATS.omenSinistralNecromancy, MATS.preservedCollarbone, MATS.runicAlloy],
            pick: ["+(47-50) to Spirit", "+(43-46) to Spirit"],
            unverified: ONE_CREATOR,
            onFail: "No Spirit: a Runic Alloy (or a Perfect Essence of Enhancement) replaces the desecrated prefix with a crafted one, then repeat this step — the bone removes the crafted modifier again. No Omen of Light and no Crystallisation omen. After the 25th miss stop and list it: the bill and the hit rate assume that stop.",
            retryFrom: { phase: "Spirit loop" },
            warning: "Never use Essence of the Breach here: its modifier is Fractured and holds the crafted slot for good.",
          },
        ],
      },
      {
        title: "Catalysts",
        steps: [
          {
            do: "Adaptive Catalysts to 20% quality before listing.",
            why: "Attribute quality also raises an attribute implicit.",
            mats: [MATS.adaptiveCatalyst],
          },
        ],
      },
    ],
    brick: "Stopping early leaves a whole +3 amulet with a filler desecrated prefix — list it. Creator's odds: Spirit 43+ about 1 reveal in 20-25 (his own weights).",
  },
};
