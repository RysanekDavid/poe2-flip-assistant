import { MATS } from "./craftMaterials";
import type { CraftGuide } from "./craftRecipes";

/**
 * Second batch of craft playbooks (docs/kb/creator-videos.md, "Recipe candidates for the app"
 * items 1-5,7,8). Split out of craftGuideData.ts to keep both files under the 500-line cap.
 * Same DOMAIN-CONTENT contract: tight prose, wallet-warnings inline, mechanics cited from the KB.
 */
export const GUIDES_2: Record<string, CraftGuide> = {
  armour_putrefaction: {
    goal: "6-mod body armour: high flat/% ES (or Evasion) + two 30%+ resistances (± Spirit/rarity jackpot).",
    shopping:
      "Cheap RARE body armour ilvl 80+, ES or ES-hybrid base (desecrated prefixes follow the base's defence type — this recipe leans ES for caster buyers). 3-mod rares are fine, every mod gets wiped. NOT corrupted (trade filters it), NOT desecrated (eyeball).",
    marketCheck: "~36 exalt (~0.5-0.6 div) all-in per try. Recorded batch sold 1/2/6/6/10/13 div, best ~18 div — one hit pays the batch. Confirm this week's asks first.",
    phases: [
      {
        title: "Prep (BEFORE the omen!)",
        steps: [
          {
            do: "Armourer's Scraps to 20% + Artificer 2 sockets — on EVERY base first.",
            why: "Putrefaction corrupts the item; quality and sockets can't be added after.",
            mats: [MATS.scrap, MATS.artificers],
            warning: "Quality + sockets FIRST. The omen corrupts. No exceptions.",
          },
        ],
      },
      {
        title: "Putrefy",
        steps: [
          {
            do: "Omen of Putrefaction active, slam a Preserved Rib.",
            why: "All mods become 6 hidden desecrated reveals (3 prefix / 3 suffix) and the item corrupts. Only works on RARE, non-desecrated, non-corrupted bases.",
            mats: [MATS.omenPutrefaction, MATS.preservedRib],
            check: "Item corrupted, all mods show as unrevealed.",
          },
        ],
      },
      {
        title: "Reveal discipline",
        steps: [
          {
            do: "Well of Souls, reveal one slot at a time — pick as you go.",
            why: "Prefixes resolve before suffixes. A sellable body = a solid defence flat + % multiplier + two 30%+ resistances.",
            pick: [
              "prefix: flat Evasion/ES (high roll)",
              "prefix: % Ev/ES — multiplies the flat (T3-T4 hybrid ≈ T1 single)",
              "prefix: hybrid %ES/Ev + Life",
              "prefix: flat Life (T3+ only)",
              "prefix: Spirit — only once defences are secured",
              "suffix: fire/cold/lightning res 30%+",
              "suffix: deflection > chaos res > attributes",
            ],
          },
          {
            do: "Keep 1-2 Omens of Abyssal Echoes in reserve — activate ONE only when a good item hits a junk option set.",
            why: "Echoes rerolls the three offered options once (~0.25 div). Worth it late on an already-good body; a waste on a fresh 1-ex base.",
            mats: [MATS.omenAbyssalEchoes],
            onFail: "No usable defence prefix in the reveals → junk, sell for scraps, next base.",
          },
          {
            do: "Socket runes to match the roll, list immediately, undercut over hours.",
            why: "ES recharge suffixes are low value (nerfed) — don't chase them.",
          },
        ],
      },
    ],
    brick: "~1 in 3 lands a sellable body. Same slot machine as the boots recipe, second-highest-demand slot.",
  },

  gloves_projectile_plus2: {
    goal: "+2 to Level of all Projectile Skills gloves, Fractured, with attack speed, flat elemental damage and a desecrated suffix.",
    shopping:
      "NORMAL Polished Bracers, Barbed Bracers, Secured Wraps or Vaal Wraps, ilvl 75+: the Perfect orbs need item level 70, and projectile damage, additional projectile and crit from Kolr's Hunt are level 75. One augment socket is enough; two means an Exceptional base (single source).",
    marketCheck: "Price finished Fractured +2 Projectile gloves first. The source states no attempts and no cost beyond \"possibly thousands of Chaos Orbs\", so no margin is computed: the materials shown are a floor.",
    phases: [
      {
        title: "Socket and build four modifiers",
        steps: [
          {
            do: "Artificer's Orb if the gloves have no socket, then socket Kolr's Hunt FIRST.",
            why: "Gloves roll '+ to Level of all Projectile Skills' only with this rune (RePoE, 'Can roll Marksman modifiers'; +2 is a suffix, modifier level 65).",
            mats: [MATS.artificers, MATS.kolrsHunt],
            warning: "Socket-bound: it can never be removed or replaced.",
          },
          {
            do: "Perfect Transmutation, Perfect Augmentation, Perfect Regal, then an Exalted Orb.",
            why: "Four modifiers on high tiers before the Chaos spam.",
            mats: [MATS.perfectTransmute, MATS.perfectAug, MATS.perfectRegal, MATS.exalted],
          },
          {
            do: "Chaos Orbs until +2 to Level of all Projectile Skills lands.",
            mats: [MATS.chaos],
            warning: "No count is stated: the route's own warning is \"possibly thousands of Chaos Orbs\". Set a budget before you start.",
            check: "Exactly 4 modifiers, one of them the +2.",
          },
          {
            do: "Fracturing Orb at exactly 4 modifiers, before any desecration.",
            why: "Needs 4 fracturable modifiers and desecrated ones cannot be fractured (RePoE), so this is 1 in 4 if the pick is even.",
            mats: [MATS.fracturing],
            onFail: "Wrong modifier fractured → sell it as a normal rare and start a new base.",
          },
        ],
      },
      {
        title: "Finish",
        steps: [
          {
            do: "Omen of Whittling + Chaos Orb for attack speed, flat lightning or cold damage, or projectile damage.",
            why: "Whittling removes the lowest-level modifier.",
            mats: [MATS.omenWhittling, MATS.chaos],
            warning: "Whittling trap: the top attack speed tier (14-16%) is only modifier level 60, so a good attack speed is often the lowest and gets removed.",
          },
          {
            do: "Omen of Sinistral Exaltation, then a Perfect Exalted Orb (or a Greater one): it can only add a prefix, so one suffix slot stays open.",
            why: "Every Abyss-only glove modifier is a suffix; an open prefix only offers base modifiers in the reveal.",
            mats: [MATS.omenSinistralExaltation, MATS.perfectExalted],
          },
          {
            do: "Ancient Rib with Omen of Abyssal Echoes; reveal at the Well of Souls.",
            why: "An Ancient bone floors the tier at modifier level 40. Marksman modifiers showing up in a reveal is unproven.",
            mats: [MATS.ancientRib, MATS.omenAbyssalEchoes, MATS.omenLight, MATS.annul],
            onFail: "Bad reveal: Omen of Light + an Orb of Annulment removes only the desecrated modifier; then repeat this step.",
            retryFrom: { phase: "Finish", step: 3 },
          },
        ],
      },
    ],
    brick: "A missed fracture is the loss: the gloves are a normal rare and the next attempt needs a new base and a new Kolr's Hunt.",
  },

  wand_alloy_crystallisation: {
    goal: "Budget caster wand: T3+ crit suffix + guaranteed cast-speed (alloy) suffix + T1-ish spell damage. ~10-30 div in, ~80-100 div sale.",
    shopping:
      "Cheap RARE wand (~5 div) with a natural T3+ crit mod, an open suffix and 2 junk prefixes, ilvl 80+. The alloy and the Essence of the Abyss each remove one of those prefixes.",
    marketCheck: "Self-crafting a ~50 div wand for ~10 div is the whole point. Price finished cast-speed/spell-damage wands; one lucky triple hit turned a 30 div craft into a 400 div sale, but price the floor.",
    phases: [
      {
        title: "Crafted slot",
        steps: [
          {
            do: "Artificer's Orb if the wand has no socket, then Astrid's Creativity in it.",
            why: "Astrid's Creativity is a Rune: 'Can have 1 additional Crafted Modifier' (limit 1).",
            mats: [MATS.artificers, MATS.astridsCreativity],
          },
        ],
      },
      {
        title: "Cast speed alloy + mana block",
        steps: [
          {
            do: "Omen of Sinistral Crystallisation, then slam a Transcendent Alloy.",
            why: "On wands the alloy writes a suffix, (26–31)% increased Cast Speed + (7–11)% of Elemental Damage as Extra Cold (poe2db). Sinistral Crystallisation makes it remove a prefix, so the crit suffix survives.",
            check: "An open suffix before you slam it.",
            mats: [MATS.omenSinistralCrystallisation, MATS.transcendentAlloy],
          },
          {
            do: "Block mana on the other junk prefix: Omen of Sinistral Crystallisation + Essence of the Abyss → Preserved Jawbone at the Well of Souls, then reveal.",
            why: "Essence of the Abyss marks the mod; the Jawbone converts it to a Desecrated slot. The conversion has a known bug — budget spare Jawbones.",
            mats: [MATS.omenSinistralCrystallisation, MATS.essenceOfTheAbyss, MATS.preservedJawbone],
            warning: "The Mark → Jawbone step can silently fail; don't assume one attempt suffices.",
          },
        ],
      },
      {
        title: "Perfect-exalt the finish",
        steps: [
          {
            // KB §1: Perfect Exalted Orb = min modifier level 50 — the step's odds assume that floor
            do: "Omen of Greater Exaltation + a Perfect Exalted Orb on the last prefix, targeting T1 spell damage / elemental-gain.",
            why: "At the Perfect Exalt's mod-level-50 floor with mana blocked, the T1 'gain' mod is ~1-in-3 to 1-in-4.",
            mats: [MATS.omenGreaterExaltation, MATS.perfectExalted],
            onFail: "Off-element/bad hit → Annulment (Sinistral/Dextral) to recover, then re-slam.",
            retryFrom: { phase: "Perfect-exalt the finish", step: 1 },
          },
          {
            do: "List it.",
          },
        ],
      },
    ],
    brick: "A missed 'gain' mod still leaves a sellable cast-speed/crit wand — list it cheap. Distinct from the ~100+ div 2-socket high-end version.",
  },

  quarterstaff_desecrate_crit: {
    goal: "~490 pdps quarterstaff with flat Physical, Critical Hit Chance and Critical Damage Bonus. ~4 div base + ~1 div mats → 6-9+ div sale.",
    shopping:
      "Magic quarterstaff bought near the TOP of its observed flat-roll range (e.g. 145-150+ of a ~130-150+ span), ilvl 80+, ~4 div. Base roll RANGE matters as much as the affix — bottom-of-range is poor value even at the same price.",
    marketCheck: "A staff's Amanamu mods carry no crit or physical damage, so this is a separate recipe from the bow craft. Price finished 400+ pdps crit staves first.",
    phases: [
      {
        title: "Flat phys",
        steps: [
          {
            do: "Greater Essence of Abrasion for guaranteed flat Physical.",
            mats: [MATS.greaterEssenceAbrasion],
            check: "Staff has flat phys + your top-roll base range.",
          },
        ],
      },
      {
        title: "Desecrate FIRST (the stop-loss)",
        steps: [
          {
            do: "Preserved Jawbone at the Well of Souls — inspect the offered options and pick the best (Abyssal Echoes to reroll once).",
            why: "No Omen of the Liege here: it works on a staff, but its Amanamu mods are Fire damage, Combo, Fire penetration and Spirit efficiency (RePoE). Look for Critical Damage Bonus or physical damage over a Fire mod.",
            mats: [MATS.preservedJawbone, MATS.omenAbyssalEchoes],
            pick: ["Crit Damage Bonus (T2+)", "high flat Physical", "increased Critical Hit Chance"],
            onFail: "Bad desecration → STOP. Don't keep exalting a dead staff; sell as-is or scrap.",
          },
        ],
      },
      {
        title: "Finish only if good",
        steps: [
          {
            do: "1-2 Exalted Orb slams ONLY if the desecration result is already good, then Artificer socket + Greater Iron Rune.",
            why: "The stop-loss is the whole edge here — exalts are wasted on a staff that didn't hit.",
            mats: [MATS.exalted, MATS.artificers],
            check: "~490 pdps tooltip → list it. Rune ~1 ex, not tracked.",
          },
        ],
      },
    ],
    brick: "Bad desecrate = you stop early, out the essence, the bone and the omen.",
  },

  amulet_desecrated_beginner: {
    goal: "Rare amulet: guaranteed T1 Rarity + a defensive/attribute prefix + a desecrated jackpot (Spirit or extra Rarity) + filler. ~4 div total.",
    shopping: "Any cheap MAGIC amulet base (~2 div), open prefix preferred.",
    marketCheck: "Profitable even on a non-jackpot life/ES/evasion result. ~1-in-15 shot at the Spirit/Rarity jackpot is the upside — price the plain T1-rarity floor, don't bank the jackpot.",
    phases: [
      {
        title: "Guarantee rarity",
        steps: [
          {
            do: "Perfect Augmentation on the open prefix (accept life/ES/evasion/Spirit/rarity), then Greater Essence of Opulence.",
            why: "Opulence guarantees T1 Rarity — that's the sellable floor every attempt hits.",
            mats: [MATS.perfectAug, MATS.greaterEssenceOpulence],
            check: "T1 Rarity on the amulet.",
          },
        ],
      },
      {
        title: "Desecrated jackpot",
        steps: [
          {
            do: "Omen of Sinistral Necromancy + a desecration bone (Collarbone) — forces the desecrated roll to a prefix, then reveal it at the Well of Souls.",
            why: "Jackpot potential: Spirit or a second Rarity line.",
            mats: [MATS.omenSinistralNecromancy, MATS.preservedCollarbone],
            onFail: "Filler prefix → fine, the T1 Rarity already makes it sellable.",
          },
          {
            do: "Omen of Greater Exaltation + an Exalted Orb (2 mods in one slam, accept filler), then list.",
            mats: [MATS.omenGreaterExaltation, MATS.exalted],
          },
        ],
      },
    ],
    brick: "Guaranteed T1 Rarity means almost every attempt is sellable — hence the high hitRate. The jackpot is gravy, not the plan.",
  },

};