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
    goal: "+2 to Level of all Projectile Skills gloves (Ice Shot/Twisters) + flat damage. Comparables 250-500 div.",
    shopping:
      "Rare glove base, HIGH ilvl (82+ for the T1 flat-damage finish). Method 1 (this playbook) chaos/annul-spams the +2 onto a rare; the magic-base alt-spam route is cheaper but slower to hit.",
    marketCheck: "Price finished +2 Projectile gloves NOW. A lower T3 flat-damage pair sold 250 div, full BiS ~500 — but ~30 currency items go into one, so confirm the ask covers it.",
    phases: [
      {
        title: "Roll + lock the +2",
        steps: [
          {
            do: "Artificer's Orb if the gloves have no socket, then socket Kolr's Hunt.",
            why: "'+ to Level of all Projectile Skills' is a Marksman modifier: gloves roll it only with this rune (RePoE RuneWarpingMarksmanInfluence, 'Can roll Marksman modifiers'; +2 is modifier level 65).",
            mats: [MATS.artificers, MATS.kolrsHunt],
            warning: "Once socketed it cannot be retrieved or replaced.",
          },
          {
            do: "Chaos/Annulment-spam the base toward +2 to Level of all Projectile Skills, stopping at exactly 4 mods: the +2 + 3 junk (an Exalted Orb adds the 4th).",
            why: "The value driver.",
            mats: [MATS.chaos, MATS.annul, MATS.exalted],
            warning: "Annulment with 2+ mods is a real coinflip — it can strip the +2 before you lock it.",
          },
          {
            do: "Fracturing Orb at exactly 4 mods.",
            why: "Needs 4 fracturable mods; desecrated mods can't be fractured and don't count (poe2db 1.0.0 patch notes) → 1-in-4 to lock the +2 forever.",
            mats: [MATS.fracturing],
            onFail: "Wrong mod fractured → sell as a normal rare, restart on a fresh base (loss lives in hitRate).",
          },
        ],
      },
      {
        title: "Finish prefixes + suffixes",
        steps: [
          {
            do: "Annul a junk mod, then Ancient Rib desecration; reveal at the Well of Souls and keep an Abyssal Echoes for one reroll.",
            why: "The desecrated finish — target T1 flat Lightning/Cold/Physical. Ancient bones floor the tier at modifier level 40 (KB §5).",
            mats: [MATS.annul, MATS.ancientRib, MATS.omenAbyssalEchoes],
            pick: ["T1 flat Cold/Lightning/Physical (32+ phys breakpoint)"],
          },
          {
            do: "Exalted Orb for a prefix, Essence of Hysteria for a suffix.",
            why: "On gloves Hysteria has one outcome, (25–29)% increased Critical Damage Bonus (poe2db); it removes a random modifier first, so check what you can afford to lose.",
            mats: [MATS.exalted, MATS.essenceOfHysteria],
          },
          {
            do: "List it.",
          },
        ],
      },
    ],
    brick: "Miss the fracture and it's a normal rare — most of the base cost comes back. One crafted mod per item (Hysteria counts as crafted).",
  },

  wand_alloy_crystallisation: {
    goal: "Budget caster wand: T3+ crit suffix + guaranteed cast-speed (alloy) suffix + T1-ish spell damage. ~10-30 div in, ~80-100 div sale.",
    shopping:
      "Cheap any-rarity wand (~5 div) with 2 open suffixes OR an existing T3+ crit mod, ilvl 80+. Prefix content is irrelevant — the alloy overwrites it.",
    marketCheck: "Self-crafting a ~50 div wand for ~10 div is the whole point. Price finished cast-speed/spell-damage wands; one lucky triple hit turned a 30 div craft into a 400 div sale, but price the floor.",
    phases: [
      {
        title: "Crit + crafted slot",
        steps: [
          {
            do: "Greater Essence of Seeking for a guaranteed T3 crit chance suffix.",
            mats: [MATS.greaterEssenceSeeking],
            check: "Wand has a crit-chance suffix.",
          },
          {
            do: "Astrid's Creativity to add a crafted-mod slot.",
            why: "The 'additional crafted modifier' orb (~4-5 div) — holds the slot until you overwrite it with a real bench craft (e.g. +X Spell Skills) at the end.",
            mats: [MATS.astridsCreativity],
            // RePoE catalog: Astrid's Creativity is a SoulCore ("Place into an empty Augment Socket…")
            unverified:
              "RePoE lists Astrid's Creativity as a Soul Core for an empty Augment socket, not a crafted-slot orb — test on a cheap wand first.",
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
            do: "Block mana on the remaining prefix: Essence of the Abyss → Preserved Jawbone at the Well of Souls.",
            why: "Essence of the Abyss marks the mod; the Jawbone converts it to a Desecrated slot. The conversion has a known bug — budget spare Jawbones.",
            mats: [MATS.essenceOfTheAbyss, MATS.preservedJawbone],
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
            do: "Overwrite the crafted placeholder with a real bench craft, then list.",
            mats: [MATS.annul],
            // PoE2 0.5 has no crafting bench (KB §7: the crafted slot is written by essences/alloys)
            unverified: "PoE2 0.5 has no crafting bench — 'bench craft' is PoE1 vocabulary; the overwrite route is unconfirmed.",
          },
        ],
      },
    ],
    brick: "A missed 'gain' mod still leaves a sellable cast-speed/crit wand — list it cheap. Distinct from the ~100+ div 2-socket high-end version.",
  },

  amulet_giga_spirit: {
    goal: "Rare amulet: Spirit (T1/T2) + global Armour/Evasion/ES + Fire/Elemental Res + a rarity/life filler. ~70 div in → ~180 div sale.",
    shopping:
      "RARE Gold Amulet (rarity implicit), ilvl 75+ — in the video, the fractured +3 from the intermediate craft. A Solar's +10–15 Spirit implicit blurs the Spirit comparables. Spirit is an ordinary amulet prefix (RePoE IncreasedSpirit1–5, top +47–50 at level 54), so Chaos Orbs can roll it on the rare.",
    marketCheck: "The Spirit hunt dominates the cost (T1 ~200-300 chaos of attempts). Price finished Spirit amulets first — the creator: Spirit 'allows you to run an extra aura', so demand is deep.",
    phases: [
      {
        title: "Hunt the Spirit",
        steps: [
          {
            do: "Chaos Orbs on the rare amulet until Spirit lands.",
            why: "Each Chaos Orb removes one random mod and adds one (KB §1). S11: T1 'will cost you probably like two or 300' chaos; the T2 fallback landed in ~30. Corrected 2026-09-30 — the old 'Magic only, repeated desecration' reading contradicted the video and RePoE.",
            mats: [MATS.chaos],
            check: "Amulet carries a Spirit prefix.",
          },
        ],
      },
      {
        title: "Convert a suffix to global defence",
        steps: [
          {
            do: "Omen of Dextral Exaltation + Greater Exalted Orb → guaranteed suffix, then Omen of Dextral Crystallisation + Perfect Essence of Enhancement.",
            why: "Converts a suffix into a 'global Armour/Evasion/ES' prefix — the creator's route once the Spirit is in (his reason, 'we can't add spirit anymore because it's not a magic item', is unverified).",
            mats: [MATS.omenDextralExaltation, MATS.greaterExalted, MATS.omenDextralCrystallisation, MATS.perfectEssenceEnhancement],
            warning: "The essence needs an open prefix and NO essence mod already on the amulet — one crafted mod per item (KB §7).",
          },
        ],
      },
      {
        title: "Resistance slam + fill",
        steps: [
          {
            do: "Fire (Xoph's) or Lightning (Esh's) Catalyst — never Cold — then Catalysing + Dextral + Greater Exaltation + a Perfect Exalted Orb.",
            why: "Catalyst biases the slam toward Fire/Elemental Res; Dextral keeps both mods on the suffixes (same-family omens stack, KB §4). Cold Catalyst is the trap (see wallet warnings).",
            mats: [MATS.xophsCatalyst, MATS.eshsCatalyst, MATS.omenCatalysingExaltation, MATS.omenDextralExaltation, MATS.omenGreaterExaltation, MATS.perfectExalted],
          },
          {
            do: "Fill the last slot via more desecration (High Life/ES/Evasion/Rarity), then catalyse cosmetically before listing.",
            why: "One Preserved Collarbone with an Omen of Abyssal Echoes ('100% worth it here', S11). Amulets don't display a quality tag — cosmetic Catalysts only inflate the numbers buyers filter on.",
            mats: [MATS.preservedCollarbone, MATS.omenAbyssalEchoes],
            warning: "Only with NO desecrated mod already on the amulet — max one per item (KB §5). The video's base still carried the intermediate craft's desecrated prefix: strip it first (Omen of Light + Orb of Annulment) or skip this step.",
          },
        ],
      },
    ],
    brick: "T2 Spirit instead of T1 is still a solid sale — the grind almost always ends in a sellable Spirit amulet, that's why hitRate is high. Distinct from the fracture-the-+3 amulet recipe.",
  },

  quarterstaff_desecrate_crit: {
    goal: "~490 pdps quarterstaff with flat Physical, Critical Hit Chance and Critical Damage Bonus. ~4 div base + ~1 div mats → 6-9+ div sale.",
    shopping:
      "Rare quarterstaff bought near the TOP of its observed flat-roll range (e.g. 145-150+ of a ~130-150+ span), ilvl 80+, ~4 div. Base roll RANGE matters as much as the affix — bottom-of-range is poor value even at the same price.",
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
            do: "Omen of Sinistral Necromancy + a desecration bone (Collarbone) — forces the desecrated roll to a prefix.",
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