/* The 2026-10-01 creator-video wave (minus the three crafts 1.0.0 broke): owner rules and fact-check corrections that must not regress.
 * Durability on every recipe,
 * craft-to-use recipes never scanned, creator numbers only as timestamped claims, badges on the creator-only mechanics. Pure data checks, no network or DB. */
import { MATS } from "../core/craftMaterials";
import { RECIPES, SCANNED_RECIPES, recipePurpose, type CraftRecipe, type GuideStep } from "../core/craftRecipes";
import { provenanceFor } from "../core/craftProvenanceData";

let fail = 0;
const ok = (name: string, cond: boolean, extra = ""): void => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fail++;
};

const WAVE3 = [
  "spear_bleed_abrasion_necro",
  "wand_cold_skills_sorcery_desecrate",
  "wand_ilvl80_perfect_orb_lottery",
  "ring_gold_rarity_opulence",
  "shield_armour_fracture",
  "jewel_liquid_fear_4mod_budget",
  "boots_es_ms_spirit_fracture",
] as const;
const CRAFT_TO_USE = ["spear_bleed_abrasion_necro", "wand_cold_skills_sorcery_desecrate", "ring_gold_rarity_opulence"];

const recipe = (key: string): CraftRecipe => {
  const r = RECIPES.find((x) => x.key === key);
  if (!r) throw new Error(`recipe ${key} missing`);
  return r;
};
const steps = (r: CraftRecipe): GuideStep[] => r.guide.phases.flatMap((p) => p.steps);
const uses = (s: GuideStep, id: string): boolean => (s.mats ?? []).some((m) => m.id === id);

function testPurpose(): void {
  const missing = WAVE3.filter((k) => !RECIPES.some((r) => r.key === k));
  ok("all seven wave-3 recipes are registered", missing.length === 0, missing.join(","));
  const use = RECIPES.filter((r) => recipePurpose(r) === "use").map((r) => r.key).sort();
  ok("exactly the three craft-to-use recipes are purpose 'use'", use.join(",") === [...CRAFT_TO_USE].sort().join(","), use.join(","));
  ok("the scanner never prices a craft-to-use recipe", SCANNED_RECIPES.every((r) => recipePurpose(r) === "sell") && SCANNED_RECIPES.length === RECIPES.length - 3);
}

function testDurability(): void {
  const noDurability = WAVE3.filter((k) => !provenanceFor(k).durability);
  ok("every wave-3 recipe has why_it_works + breaks_when", noDurability.length === 0, noDurability.join(","));
  const CREATOR_ONLY_MECHANIC = ["boots_es_ms_spirit_fracture"];
  const overGraded = CREATOR_ONLY_MECHANIC.filter((k) => provenanceFor(k).durability?.claim.v !== "uv");
  ok("recipes resting on a creator-only mechanic are graded unverified", overGraded.length === 0, overGraded.join(","));
  const verified = WAVE3.filter((k) => ["vp", "vs"].includes(provenanceFor(k).durability?.claim.v ?? ""));
  ok("no wave-3 mechanic is graded verified/2+ sources (creator-sourced wave)", verified.length === 0, verified.join(","));
}

function testCreatorNumbers(): void {
  const noClaims = WAVE3.filter((k) => (provenanceFor(k).creatorClaims ?? []).length === 0);
  ok("every wave-3 recipe carries timestamped creator claims", noClaims.length === 0, noClaims.join(","));
  // a creator's price is context, never the headline: no Div/exalt amounts in goal or market check
  const AMOUNT = /\d[\d,.]*\s*(div|divines?|ex|exalts?)\b/i;
  const headlineText = (r: CraftRecipe): string[] => [r.guide.goal, r.guide.marketCheck, r.guide.shopping, r.base.note, r.result.note, ...r.materials.map((m) => m.note ?? "")];
  const headline = WAVE3.filter((k) => headlineText(recipe(k)).some((t) => AMOUNT.test(t)));
  ok("no creator price in a wave-3 goal, shopping list, market check, leg or material note", headline.length === 0, headline.join(","));
  const videos = WAVE3.flatMap((k) => provenanceFor(k).sources).filter((s) => s.kind === "video");
  const unlinked = videos.filter((s) => s.url !== null || s.title !== null || s.creator === null || !s.ref?.startsWith("docs/kb/sources/transcripts/"));
  ok("wave-3 videos are untitled, unlinked and cited by creator + committed transcript", videos.length > 0 && unlinked.length === 0, unlinked.map((s) => s.ref).join(" | "));
}

function testFracturesAndBadges(): void {
  // 1.0.0: desecrated mods can't be fractured and don't count, so no fracture step may lean on one
  const fractures = RECIPES.flatMap((r) => steps(r).filter((st) => uses(st, MATS.fracturing.id)).map((st) => ({ key: r.key, st })));
  const blocked = fractures.filter(({ st }) => (st.mats ?? []).some((m) => /preserved|ancient|necromancy/i.test(m.id))).map((f) => f.key);
  ok("no fracture step spends a desecration as a blocker", fractures.length > 0 && blocked.length === 0, blocked.join(","));
  const rib = steps(recipe("boots_es_ms_spirit_fracture")).find((st) => uses(st, MATS.ancientRib.id));
  ok("a second desecration is warned off", /can't be desecrated again/.test(rib?.warning ?? ""));
  const prefixes = recipe("boots_es_ms_spirit_fracture").guide.phases.find((p) => p.title === "Prefixes")?.steps ?? [];
  ok("boots: the slams annul only unfractured prefixes", /unfractured/.test(prefixes[0]?.do ?? ""));
  ok("boots: the Ancient Rib round says how to strip a miss", /Omen of Light/.test(prefixes[1]?.onFail ?? ""));
}

testPurpose();
testDurability();
testCreatorNumbers();
testFracturesAndBadges();
console.log(fail === 0 ? "\nALL PASS" : `\n${fail} FAILED`);
process.exit(fail === 0 ? 0 : 1);
