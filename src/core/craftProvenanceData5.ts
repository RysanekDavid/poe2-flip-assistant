import type { RecipeProvenance, RecipeSource } from "./craftProvenance/schema";

/**
 * Provenance for the hot-item recipes (craftRecipeData11/12.ts). docs/research/hot-item-routes.md
 * holds each route's evidence: what a creator showed, what is derived from the crafting rules, and
 * whether finished items with the same crafted and desecrated modifiers are being worn. A route no
 * creator showed end to end is graded "uv" however sound its single steps are.
 */

const ROUTES = "docs/research/crafts-1.0-routes.md";
const HOT = "docs/research/hot-item-routes.md";
const KB = "docs/research/poe2-crafting-knowledge.md";
const DB = "https://poe2db.tw/us/";
const PATCH = "1.0.1";

const video = (creator: string, date: string): RecipeSource => ({ kind: "video", title: null, url: null, creator, date, datePrecision: "listing", tier: "primary", ref: ROUTES });
const guide = (title: string, url: string): RecipeSource => ({ kind: "guide", title, url, creator: null, date: null, datePrecision: null, tier: "secondary", ref: null });
const DERIVED: RecipeSource = { kind: "kb", title: "Route derived from the crafting rules", url: null, creator: null, date: null, datePrecision: null, tier: "secondary", ref: HOT };
const RULES: RecipeSource = { kind: "kb", title: "Crafting knowledge base", url: null, creator: null, date: null, datePrecision: null, tier: "secondary", ref: KB };

const CERTAIN = "Not measured. Every modifier the price search asks for is certain on the bought base; 0.8 is a cautious cut for the random ones that decide whether it sells at the median.";
const reveal = (what: string): string => `Not measured: modifier weights are unknown. A guess at how often one reveal offers ${what}, without resets.`;

interface Entry {
  sources: RecipeSource[];
  rate: string;
  why: string;
  breaks: string[];
  v: "ss" | "uv";
  src: string[];
  note: string;
}

const entry = (e: Entry): RecipeProvenance => ({
  patchVerified: PATCH,
  status: "draft",
  sources: e.sources,
  hitRateBasis: { basis: "unknown", n: null, note: e.rate },
  extraEntityRefs: [],
  kbRuleRefs: ["§4", "§5", "§7"],
  durability: { why_it_works: e.why, breaks_when: e.breaks, claim: { v: e.v, src: e.src, note: e.note } },
});

export const HOT_PROVENANCE: Record<string, RecipeProvenance> = {
  sword_2h_phys_attack_levels: entry({
    sources: [video("Arkk", "2026-12-21"), RULES],
    rate: CERTAIN,
    why: "The bought % Physical, the essence's flat Physical and the crafted +3 are all certain, because the junk suffix is the only one the second essence can remove.",
    breaks: ["Astrid's Creativity stops allowing a second crafted modifier.", "Perfect Essence of Battle or Astrid's Creativity prices spike."],
    v: "ss",
    src: ["https://youtu.be/-Z25r_cGWcA", `${DB}Perfect_Essence_of_Battle`, `${DB}Greater_Essence_of_Abrasion`],
    note: "Arkk's route. The junk suffix and the order around it are ours; the omen's item text supports them.",
  }),
  crossbow_phys_attack_levels: entry({
    sources: [guide("PoExile: crossbow crafting", "https://poexile.com/crafting/items/crossbows/"), DERIVED],
    rate: CERTAIN,
    why: "The same two essences as on the two-hand sword: flat Physical and +3 are certain on a bought % Physical base.",
    breaks: ["Astrid's Creativity stops allowing a second crafted modifier.", "Perfect Essence of Battle or Astrid's Creativity prices spike."],
    v: "uv",
    src: ["https://poexile.com/crafting/items/crossbows/", `${DB}Perfect_Essence_of_Battle`],
    note: "PoExile lists the two essences. The junk suffix and the order around it are ours; the omen's item text supports them.",
  }),
  dagger_phys_haste: entry({
    sources: [guide("PoExile: one-hand physical weapons", "https://poexile.com/crafting/items/one-hand-physical/"), DERIVED],
    rate: reveal("flat Physical or the % Physical hybrid"),
    why: "The essence makes top-end attack speed certain, so only one reveal is left to luck.",
    breaks: ["Greater Essence of Haste changes.", "Magic 155%+ Physical daggers get as expensive as finished ones."],
    v: "uv",
    src: ["https://poexile.com/crafting/items/one-hand-physical/", `${DB}Greater_Essence_of_Haste`],
    note: "PoExile shows Haste only as a fallback on a weapon that already has flat Physical. The order here is ours; each step follows the item texts.",
  }),
  staff_spell_transcendent: entry({
    sources: [video("anime princess", "2026-12-16"), guide("Exilesbase: caster crafting in 1.0", "https://exilesbase.com/blog/poe2-caster-crafting-1-0"), RULES],
    rate: CERTAIN,
    why: "+4 is bought, spell damage and cast speed are crafted, and the junk suffix is the only one the alloy can remove.",
    breaks: ["Astrid's Creativity stops allowing a second crafted modifier.", "Transcendent Alloy changes what it adds to staves.", "Magic +4 staves get as expensive as finished ones."],
    v: "ss",
    src: ["https://youtu.be/Ro_Hyttxlrg", `${DB}Transcendent_Alloy`, `${DB}Greater_Essence_of_Sorcery`],
    note: "The video fills the suffixes before the alloy, which can lose one of them. Here the alloy goes first, with the omen.",
  }),
  sceptre_minion_allies_spirit: entry({
    sources: [video("MinionCasualMaster", "2026-12-16"), DERIVED],
    rate: reveal("45%+ increased Spirit, with one Abyssal Echoes reroll"),
    why: "+4 is bought and ally damage is crafted, so the only luck that matters is one Spirit reveal.",
    breaks: ["Greater Essence of Command changes.", "Magic +4 minion sceptres get as expensive as finished ones."],
    v: "uv",
    src: ["https://youtu.be/KhGQEpqxSK4", `${DB}Greater_Essence_of_Command`],
    note: "The video does not name its essence or bone; those two come from the item texts and from finished sceptres.",
  }),
  gloves_melee_plus2_life: entry({
    sources: [video("Arkk", "2026-12-17"), DERIVED],
    rate: CERTAIN,
    why: "Two modifiers are bought and the third is crafted, so the gloves are sellable before the first random step.",
    breaks: ["Magic gloves with both modifiers stop being listed or cost as much as finished ones."],
    v: "uv",
    src: ["https://youtu.be/wRR2VZfZVQ0", `${DB}Greater_Essence_of_the_Body`],
    note: "Arkk makes the same item from many white bases. Buying the magic pair and adding Life is our shorter version.",
  }),
  amulet_melee_plus3_life: entry({
    sources: [DERIVED, RULES],
    rate: CERTAIN,
    why: "+3 is bought and Life is crafted, so the amulet is sellable before the first random step.",
    breaks: ["Magic +3 Melee amulets cost as much as finished ones.", "Greater Essence of the Body changes."],
    v: "uv",
    src: [`${DB}Greater_Essence_of_the_Body`, `${DB}Preserved_Collarbone`],
    note: "No creator shows this budget route. Each step follows the item texts.",
  }),
  focus_spell_transcendent: entry({
    sources: [guide("PoExile: focus crafting", "https://poexile.com/crafting/items/foci/"), DERIVED],
    rate: reveal("Energy Shield big enough for 150+"),
    why: "+1 is bought and the alloy's cast speed is certain. It needs no Astrid's Creativity, which leaves that for the wand.",
    breaks: ["Transcendent Alloy changes what it adds to foci."],
    v: "uv",
    src: ["https://poexile.com/crafting/items/foci/", `${DB}Transcendent_Alloy`],
    note: "PoExile shows the alloy on a +1 focus. The Rib step and the order are ours.",
  }),
  ring_mana_cast_speed: entry({
    sources: [DERIVED, RULES],
    rate: CERTAIN,
    why: "Two modifiers are bought and the third is crafted, so the ring is sellable before the first random step.",
    breaks: ["Magic rings with both modifiers stop being listed or cost as much as finished ones."],
    v: "uv",
    src: [`${DB}Greater_Essence_of_Opulence`, `${DB}Mana`],
    note: "No creator shows this route. How often such magic rings are for sale was not checked.",
  }),
  armour_ar_life: entry({
    sources: [video("Arkk", "2026-12-15"), DERIVED],
    rate: reveal("another Armour prefix"),
    why: "Life is bought and % Armour is crafted, so one reveal decides between a good and a very good one.",
    breaks: ["Greater Essence of Enhancement changes.", "Magic Armour bodies with 180+ Life get as expensive as finished ones."],
    v: "uv",
    src: ["https://youtu.be/2fcmiojRlR0", `${DB}Greater_Essence_of_Enhancement`],
    note: "Arkk uses the same steps for resistances. Aiming them at Life and Armour is ours.",
  }),
  boots_ar_ms35: entry({
    sources: [video("Arkk", "2026-12-14"), DERIVED],
    rate: reveal("an Armour prefix"),
    why: "35% movement speed is bought and Life is crafted: both stay whatever the reveal gives.",
    breaks: ["Magic boots with 35% movement speed get as expensive as finished ones."],
    v: "uv",
    src: ["https://youtu.be/pmDSRsXJ4ao", `${DB}Greater_Essence_of_the_Body`],
    note: "Arkk adds movement speed with an essence at the end. Buying the 35% first and crafting Life is ours.",
  }),
};
