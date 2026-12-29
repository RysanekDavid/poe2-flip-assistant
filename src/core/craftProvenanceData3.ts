import type { CreatorClaim, RecipeProvenance, RecipeSource } from "./craftProvenance/schema";

/**
 * Provenance, durability and creator claims for the 2026-10-01 creator-video wave
 * (craftRecipeData8.ts + craftRecipeData9.ts), merged into craftProvenanceData.ts and validated there.
 *
 * Every step was read off the creator's timestamped auto-caption transcript, committed under
 * docs/kb/sources/transcripts/22–30 (line 2 of each holds the YouTube URL). The sources carry no
 * link and no title: test:craft-provenance only accepts a linked video whose creator matches its
 * oEmbed author_name in docs/kb/sources/oembed.json, which these videos lack, and an untitled
 * source renders as its creator, date and claim timestamps. Creators are the names from the
 * researcher's search listing (Belton also names himself, video 0:01); dates are that listing's,
 * precision "listing", and null where it showed none.
 *
 * Grades (src/lib/claim.ts) sit on each recipe's why_it_works at its weakest link: "syn" where every
 * mechanic in it is item text or RePoE, "uv" where it rests on a creator- or player-demonstrated
 * interaction. Creator prices and sales are only `creatorClaims` — dated, timestamped context; the
 * margin always comes from live prices, and craft-to-use recipes show none.
 */

const TRANSCRIPTS = "docs/kb/sources/transcripts";

function video(file: string, creator: string, listingDate: string | null): RecipeSource {
  return {
    kind: "video",
    title: null,
    url: null,
    creator,
    date: listingDate,
    datePrecision: listingDate === null ? null : "listing",
    tier: "primary",
    ref: `${TRANSCRIPTS}/${file}`,
  };
}

const SPEAR = video("22-bleed-spear-craft-bosorkana.txt", "Bosorkana", "2026-09-18");
const COLD_WAND = video("23-league-start-body-belt-wand-crafts-asaveq.txt", "ASaVeQ", "2026-09-06");
const LOTTERY = video("24-ilvl-80-dueling-wand-perfect-orb-lottery-belton.txt", "Belton", null);
const PLUS4 = video("25-plus-6-to-plus-8-spellslinger-wand-belton.txt", "Belton", null);
const GOLD_RING = video("26-gold-ring-item-rarity-craft-diztoh.txt", "Diztoh", "2026-09-11");
const DUSK = video("27-dusk-ring-four-flat-damage-craft-asaveq.txt", "ASaVeQ", null);
const SHIELD = video("28-2000-armour-tower-shield-craft-lilbotq.txt", "LilBotQ", "2026-09-11");
const JEWELS = video("29-budget-and-5-mod-jewel-crafting-lilbotq.txt", "LilBotQ", "2026-09-14");
const BOOTS = video("30-35-ms-mana-stacker-boots-craft-asaveq.txt", "ASaVeQ", null);

const POE2DB = "https://poe2db.tw/us/";
const FORUM_ALLOY = "https://www.pathofexile.com/forum/view-thread/3949532";
const GGG_ALLOY_BUG = "GGG treats Crystallisation-on-alloys as a bug and fixes it.";

function said(source: RecipeSource, at: string, text: string): CreatorClaim {
  if (source.ref === null) throw new Error(`creator claim "${text}" cites a source with no ref`);
  return { text, at, sourceRef: source.ref };
}

/** Wave-3 entries share these fields; each sets its own sources, durability and claims. */
function draft(rest: Omit<RecipeProvenance, "patchVerified" | "status" | "extraEntityRefs">): RecipeProvenance {
  return { patchVerified: "0.5.5b", status: "draft", extraEntityRefs: [], ...rest };
}

const WEAPONS: Record<string, RecipeProvenance> = {
  spear_bleed_abrasion_necro: draft({
    sources: [SPEAR],
    hitRateBasis: { basis: "creator_claim", n: null, note: "The creator gets the % Physical + Accuracy hybrid in 'three out of four crafts' (2:42–2:46); everything else lands." },
    kbRuleRefs: ["§1", "§4", "§5", "§7"],
    durability: {
      why_it_works:
        "The essence's flat Physical and the Sinistral-forced desecration land every time, and Abyssal Echoes gives the reveal a second set of options — only the reveal and the two exalted suffixes are random. A bleed build scales on the spear's physical damage, so the craft stays useful while bleed spears are played.",
      breaks_when: [
        "Bleed spear builds leave the meta (the creator only crafts it when bought bleed spears are poor value).",
        "The % Physical + Accuracy hybrid stops showing up in Sinistral reveals, or its weight changes.",
        "Omen of Light, Jawbone or Omen of Greater Exaltation prices spike, making each retry dearer than a new base.",
      ],
      claim: {
        v: "syn",
        src: [`${POE2DB}Greater_Essence_of_Abrasion`, `${POE2DB}Omen_of_Sinistral_Necromancy`, `${POE2DB}Omen_of_Abyssal_Echoes`],
        note: "Item texts verified; how often the hybrid is offered is the creator's footage only.",
      },
    },
    creatorClaims: [
      said(SPEAR, "0:02–0:14", "Max hit 400–500 with plus levels; about 2 minutes of crafting."),
      said(SPEAR, "0:18–0:24", "Spears of similar damage cost '50 divs plus' on trade."),
    ],
  }),
  wand_cold_skills_sorcery_desecrate: draft({
    sources: [COLD_WAND],
    hitRateBasis: { basis: "unknown", n: null, note: "Curated: every step lands; 0.6 shades the reveal, since RePoE lists three Amanamu wand prefixes." },
    kbRuleRefs: ["§4", "§5", "§7"],
    durability: {
      why_it_works:
        "The Liege guarantees an Amanamu desecration and Sinistral puts it on a prefix, so with the essence's Spell Damage the prefixes are set before any random slam; (74–89)% increased Elemental Damage is one of three Amanamu wand prefixes in RePoE.",
      breaks_when: [
        "A patch changes the Amanamu wand prefix pool.",
        "Cold-spell builds (Grim Pillar) leave the meta.",
        "Omen of the Liege prices spike.",
      ],
      claim: {
        v: "syn",
        src: [`${POE2DB}Omen_of_the_Liege`, `${POE2DB}Omen_of_Sinistral_Necromancy`, `${POE2DB}Greater_Essence_of_Sorcery`],
        note: "Item texts and the RePoE wand pool; the creator's 'the Amanamu prefix' is narrower than RePoE.",
      },
    },
    creatorClaims: [said(COLD_WAND, "20:34–20:41", "His Grim Pillar DPS went from 5.2k to 7k with this league-start wand.")],
  }),
  wand_ilvl80_perfect_orb_lottery: draft({
    sources: [LOTTERY],
    hitRateBasis: { basis: "creator_claim", n: 41, note: "The creator hit 6 of 41 bases across four hit kinds (2:41–2:47); the T1 Spell Damage leg is taken as about a third of those." },
    kbRuleRefs: ["§1", "§3"],
    durability: {
      why_it_works:
        "Perfect orbs never roll below modifier level 70, so on an ilvl-80 Dueling Wand every roll is a high tier, and the source buys ilvl 80 to keep later Whittles safe (his pre-1.0.0 reasoning). A hit is a fracture base other crafters pay for.",
      breaks_when: [
        "Dueling Wand base prices rise — the creator says his own videos cause short spikes (29:17–30:00).",
        "Perfect Transmutation or Augmentation prices rise.",
        "Fewer crafters buy ilvl-80 fracture bases.",
        "A patch moves the wand tier gates or the Perfect-orb floors.",
      ],
      claim: {
        v: "syn",
        src: [`${POE2DB}Perfect_Orb_of_Augmentation`],
        note: "Floors from KB §1 (poe2db); tier levels from the committed RePoE snapshot. The demand for ilvl-80 bases is the creator's.",
      },
    },
    creatorClaims: [
      said(LOTTERY, "2:41–3:31", "6 hits from 41 bases; about 70 div spent, about 295 div back so far."),
      said(LOTTERY, "6:46–8:03", "A T1 Spell Damage hit is '80 divs just with the spell damage'; spell-crit-only bases 25–30 div."),
      said(LOTTERY, "18:28–18:59", "The cheapest T1 Spell Damage wands list at 80 div; he calls 100 the baseline."),
      said(LOTTERY, "21:58–22:06", "30%-quality bases list at 55, 70 and 100 div."),
      said(LOTTERY, "25:31–26:57", "His summary: about 70 div spent for a ~245 div profit, in about an hour."),
    ],
  }),
};

const OTHERS: Record<string, RecipeProvenance> = {
  ring_gold_rarity_opulence: draft({
    sources: [GOLD_RING],
    hitRateBasis: { basis: "unknown", n: null, note: "Curated: the essence and the desecration always land; 0.8 covers an unusable resistance reveal." },
    kbRuleRefs: ["§4", "§5", "§7", "§8"],
    durability: {
      why_it_works:
        "Three rarity sources stack on one ring — the Gold Ring implicit, a rarity prefix and the essence's rarity suffix — while the desecration slot adds a resistance, so a farmer gains rarity without giving up resistances.",
      breaks_when: ["The Gold Ring implicit or the Opulence ring mod changes.", "Preserved Collarbone prices spike.", "Item rarity stops paying for farming builds."],
      claim: {
        v: "syn",
        src: [`${POE2DB}Greater_Essence_of_Opulence`, `${POE2DB}Omen_of_Dextral_Necromancy`],
        note: "Implicit and mod pools from RePoE; that a suffix-rarity base blocks the essence is creator-only.",
      },
    },
    creatorClaims: [
      said(GOLD_RING, "1:11–1:20", "Paid about 5 div for the base; a 'Magpie's Gold Ring of Ice' is cheaper."),
      said(GOLD_RING, "5:51–5:56", "Item rarity on his character went from 68% to 93%."),
    ],
  }),
  shield_armour_fracture: draft({
    sources: [SHIELD],
    hitRateBasis: { basis: "unknown", n: null, note: "1 in 4 on 4 fracturable mods (1.0.0), shaded for corrupting infusers. The creator calls his run unrepeatably lucky." },
    kbRuleRefs: ["§1", "§2", "§4", "§5", "§7"],
    durability: {
      why_it_works:
        "Shield Wall adds '5 to 7 Physical Damage per 15 Armour on Shield' (RePoE), so Shield Wall builds pay for shield Armour. With four fracturable mods the fracture is 1 in 4, and rolling the flat Armour before the fracture keeps the best value, because fractured values are Divine-proof.",
      breaks_when: [
        "Shield Wall's damage per shield Armour is nerfed.",
        "Ancient Rib or Omen of Light prices spike.",
        "Vaal Armourer's Infuser behaviour changes.",
      ],
      claim: { v: "syn", src: [`${POE2DB}Fracturing_Orb`], note: "Shield Wall's stat text is from the committed RePoE snapshot; fracture rules from KB §2." },
    },
    creatorClaims: [
      said(SHIELD, "0:29–0:55", "Warns that his luck on this shield is not repeatable."),
      said(SHIELD, "8:21–8:26", "Each desecration reroll costs about 8 div."),
      said(SHIELD, "9:21–9:43", "The whole craft cost him ~20 div; a comparable shield with full resistances lists at 228 div."),
    ],
  }),
  jewel_liquid_fear_4mod_budget: draft({
    sources: [JEWELS],
    hitRateBasis: { basis: "creator_claim", n: null, note: "The creator: 'a 50% chance' that the liquid keeps your good suffix (3:17–3:25, 8:30–8:35)." },
    kbRuleRefs: ["§6"],
    durability: {
      why_it_works:
        "A 4-mod jewel with one junk mod is still a jewel with three good mods. Concentrated Liquid Fear adds a crafted Critical Damage Bonus suffix and — on the creator's footage — removes one of the two suffixes 50/50, so about half the attempts turn the junk into a fourth good mod.",
      breaks_when: [
        "The liquid costs more than half the uplift from a 3-mod to a 4-mod jewel.",
        "A patch changes which mod a Liquid Emotion removes (KB §6 (a) is still unverified).",
        "Critical Damage Bonus builds fall out of the meta.",
      ],
      claim: { v: "uv", src: [`${POE2DB}Concentrated_Liquid_Fear`], note: "The item text is verified; the same-side 50/50 removal is the creator's footage and KB §6 (a)'s unverified model." },
    },
    creatorClaims: [
      said(JEWELS, "8:36–9:11", "A 100-exalt base plus a ~40-exalt liquid became a 6–7 div jewel; about half a divine per attempt."),
      said(JEWELS, "22:14–22:21", "Budget jewels sold for 2–5 div."),
    ],
  }),
  boots_es_ms_spirit_fracture: draft({
    sources: [BOOTS],
    hitRateBasis: { basis: "unknown", n: null, note: "Curated: a useless fracture drops the base, and a finished pair must still carry the 35% MS + mana the leg searches; the prefix loops add cost, not misses." },
    kbRuleRefs: ["§1", "§2", "§3", "§4", "§5", "§7"],
    durability: {
      why_it_works:
        "35% Movement Speed boots are wanted by every build. Astrid's Creativity lets two guaranteed crafted suffixes — Spirit and socketed-augment effect — sit next to a fractured suffix, and the desecration and slam routes make the prefixes near-deterministic.",
      breaks_when: [
        "The mana-stacker meta fades and mana on boots loses value.",
        "Ancient Rib or Omen of Light prices spike.",
        "Astrid's Creativity or Mystic Alloy prices rise.",
        "A patch changes how many crafted mods Astrid's Creativity allows.",
      ],
      claim: {
        v: "uv",
        src: [`${POE2DB}Astrids_Creativity`, `${POE2DB}Mystic_Alloy`, `${POE2DB}Essence_of_Horror`],
        note: "Item texts verified in the 2026-10-01 fact-check, but the two crafted suffixes rest on the creator's omen-less Mystic Alloy / Essence of Horror on full prefixes — creator-only.",
      },
    },
    creatorClaims: [
      said(BOOTS, "1:01–1:24", "Earlier pairs sold for 100 div and 50 div."),
      said(BOOTS, "21:00–22:17", "Five pairs cost ~300–400 div; unsanctified they price at ~100–150 div each."),
      said(BOOTS, "22:29–23:10", "Sanctified Movement Speed rolled 38/32/36/37/35."),
    ],
  }),
};

/** The 2026-10-01 wave. */
export const WAVE3_PROVENANCE: Record<string, RecipeProvenance> = { ...WEAPONS, ...OTHERS };
