import type { RecipeProvenance, RecipeSource } from "./craftProvenance/schema";

/**
 * Provenance for the 1.0 Lightning Arrow Deadeye wave: the physical bow and the Spirit amulet
 * (craftRecipeData10.ts) and the rewritten +2 Projectile gloves. Merged into craftProvenanceData.ts
 * and validated there.
 *
 * Creators are the oEmbed author names in docs/kb/sources/oembed.json; dates are search listings.
 * The routes were read off the videos' captions into docs/research/crafts-1.0-routes*.md and
 * checked against 1.0.1 game data in deadeye-routes-fact-check.md. Every route rests on ONE creator,
 * so every claim is graded "ss". Creator prices are dated statements, never app prices.
 */

const ROUTES = "docs/research/crafts-1.0-routes.md";
const ROUTES_2 = "docs/research/crafts-1.0-routes-2.md";
const POE2DB = "https://poe2db.tw/us/";

function video(title: string, url: string, creator: string, date: string, ref: string): RecipeSource {
  return { kind: "video", title, url, creator, date, datePrecision: "listing", tier: "primary", ref };
}

const BOW = video("How to Craft a High-DPS Physical Bow for 1.0 on a Budget - Path of Exile 2", "https://youtu.be/21Sd4V1YLns", "Fubgun", "2026-12-19", ROUTES);
const AMULET = video("How To Craft Spirit +3 Amulets With The Double Fracture Essence Cycle Tech!", "https://youtu.be/laE4-h21Fg4", "XTheFarmerX", "2026-12-21", ROUTES_2);
const GLOVES = video("Don't Craft +2 Projectile Gloves Until You Watch This! | PoE 2", "https://youtu.be/aeFtq-HEZyE", "anime princess", "2026-12-21", ROUTES);

const PATCH = "1.0.1";

export const DEADEYE_PROVENANCE: Record<string, RecipeProvenance> = {
  bow_phys_abrasion_amanamu: {
    patchVerified: PATCH,
    status: "draft",
    sources: [BOW],
    hitRateBasis: {
      basis: "unknown",
      n: null,
      note: "No attempts stated (the creator made one bow). 0.33 = attack speed as one of the three Amanamu suffixes, split evenly (weights unknown), one bone and no retries — the cautious end.",
    },
    extraEntityRefs: [],
    kbRuleRefs: ["§4", "§5", "§7"],
    durability: {
      why_it_works:
        "The bought % Physical prefix, the Greater Essence's flat Physical and the Perfect Essence's +2 Attack Skills are all guaranteed, and the Liege-forced desecration picks from only three suffixes, one of them attack speed.",
      breaks_when: [
        "A patch changes the Amanamu bow suffix pool or either essence.",
        "Perfect Essence of Battle or Astrid's Creativity prices spike.",
        "Physical Lightning Arrow Deadeye bows stop selling.",
      ],
      claim: {
        v: "ss",
        src: ["https://youtu.be/21Sd4V1YLns", `${POE2DB}Greater_Essence_of_Abrasion`, `${POE2DB}Perfect_Essence_of_Battle`],
        note: "Item texts and RePoE pools checked; the route is Fubgun's alone. His 2026-12-19 figures: about 11-12 div all in, a 571 DPS result he estimates at 40-45 div.",
      },
    },
  },
  amulet_plus3_spirit_loop: {
    patchVerified: PATCH,
    status: "draft",
    sources: [AMULET],
    hitRateBasis: {
      basis: "unknown",
      n: null,
      note: "XTheFarmerX estimates Spirit 43+ at 1 in 20-25 per reveal (his own weights, about 5 rerolls shown). At the cautious end of that, stopping on Spirit or after 25 reveals: 0.64 = 1 − (24/25)^25, and the material bill pays the mean of that loop, 16 reveals.",
    },
    extraEntityRefs: ["perfect-essence-of-enhancement"],
    kbRuleRefs: ["§4", "§5", "§7", "§8"],
    durability: {
      why_it_works:
        "With three prefixes full and two Fractured, the bone and the reset alloy each have one legal target, so one prefix can be rerolled as often as you like without Omen of Light.",
      breaks_when: [
        "A patch lets a Fractured modifier be replaced, or changes what Auric Gold does.",
        "Preserved Collarbone, Omen of Sinistral Necromancy or Runic Alloy prices spike.",
        "The loop turns out not to hold in your hands: nobody else has reproduced it.",
      ],
      claim: {
        v: "ss",
        src: ["https://youtu.be/laE4-h21Fg4", `${POE2DB}Auric_Gold`],
        note: "SINGLE SOURCE for the loop and its odds; a Japanese summary of the same video reports no second creator. His 2026-12-21 figures: about 35 div of costs for a 50 div amulet, about 10 div of it for Spirit.",
      },
    },
  },
  gloves_projectile_plus2: {
    patchVerified: PATCH,
    status: "draft",
    sources: [GLOVES],
    hitRateBasis: {
      basis: "unknown",
      n: null,
      note: "No attempts or cost stated. The fracture is 1 in 4 on four modifiers; 0.15 shades it for the finishing steps — the cautious end. The cost is open too: no Chaos count is stated, so no margin is computed.",
    },
    extraEntityRefs: [],
    kbRuleRefs: ["§1", "§2", "§4", "§5"],
    durability: {
      why_it_works:
        "Kolr's Hunt opens the +2 Projectile suffix on gloves, and fracturing it at exactly four modifiers locks it for every later step.",
      breaks_when: [
        "Kolr's Hunt or the Marksman modifiers change.",
        "Fracturing Orb or base prices rise above what a Fractured +2 glove sells for.",
      ],
      claim: {
        v: "ss",
        src: ["https://youtu.be/aeFtq-HEZyE", `${POE2DB}Fracturing_Orb`],
        note: "Rune tiers and fracture rules checked against game data; the step order is anime princess's alone.",
      },
    },
  },
};
