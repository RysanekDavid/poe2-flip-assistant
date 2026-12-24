/*
 * What the item windows show on the hit, "it failed" and "continue anyway" paths, for every recipe
 * and for generated plans. Run: tsx src/scripts/testCraftItemStates.ts
 */
import { parseStoredScreen, serializeScreen } from "../components/craft/guideSession";
import { planStepItems, type PlanItemSource } from "../components/craft/planner/planItemView";
import { recipeStepItems, showcaseStage, type StepItems } from "../components/craft/recipeStates";
import { diffItems, sameItem } from "../components/ui/item/itemDiff";
import { recipePreviews } from "../core/craftPreview/recipePreviews";
import { RECIPES } from "../core/craftRecipes";
import { flattenGuide } from "../core/craftRetry";
import type { ItemView, ResolvedPreview } from "../core/itemView";

let failures = 0;
function ok(name: string, cond: boolean, extra = ""): void {
  console.log(`  ${cond ? "PASS" : "FAIL"} ${name}${cond || !extra ? "" : `  (${extra})`}`);
  if (!cond) failures++;
}

const previews = recipePreviews();
const preview = (key: string): ResolvedPreview => {
  const hit = previews[key];
  if (!hit) throw new Error(`no preview for ${key}`);
  return hit;
};

function at(key: string, step: number, failed = false, misses: number[] = []): StepItems {
  const items = recipeStepItems(preview(key))({ idx: step - 1, failed, misses });
  if (!items) throw new Error(`${key} step ${step}: nothing to show`);
  return items;
}

const keys = (item: ItemView | null): string => (item?.lines ?? []).map((l) => l.key).sort().join(",");

function helmetPaths(): void {
  const k = "helmet_tiara_es";
  const hit = at(k, 2);
  ok("a remedy step on the hit path keeps the hit item and draws no outcome", keys(hit.now) === "LocalIncreasedEnergyShield8" && hit.next === null && hit.note !== null);
  const fail = at(k, 1, true);
  ok("it failed shows the miss, not the success", fail.missed && keys(fail.next) === "LightningResist7" && fail.nextLabel === "if it missed");
  const remedy = at(k, 2, false, [1]);
  ok("continue anyway starts the remedy from the miss", keys(remedy.now) === "LightningResist7" && keys(remedy.next) === "LightningResist7,LocalIncreasedEnergyShield8");
  ok("the miss is carried into later steps", keys(at(k, 3, false, [1]).next).includes("LightningResist7"));
  const again = at(k, 3, false, [1, 2]);
  ok("a failed remedy is carried too", keys(again.now) === "LightningResist7,p-aug" && again.next !== null);
  const lost = at(k, 6, false, [1, 4]);
  ok("a second unrelated miss is said, not guessed", lost.next === null && lost.nowLabel === "before the miss at step 4" && lost.note !== null);
  const optional = at(k, 7, false, [1]);
  ok("an optional gamble is not drawn after a miss", optional.next === null && optional.note !== null);
  ok("an optional gamble is labelled on the hit path", at(k, 7).nextLabel === "if you take the optional step");
}

function otherPaths(): void {
  const bare = at("bow_amanamu", 2, true);
  ok("a failed step without a drawn miss shows only the item before it", bare.next === null && bare.nowLabel === "your item before this step" && keys(bare.now) === keys(at("bow_amanamu", 2).now));
  const carried = at("bow_amanamu", 3, false, [2]);
  ok("carrying on from it says the preview no longer knows", carried.next === null && carried.nowLabel === "before the miss at step 2");
  const lottery = "wand_ilvl80_perfect_orb_lottery";
  ok("the infusers are not drawn on a hit", at(lottery, 3).next === null);
  ok("the infusers start from the missed item", keys(at(lottery, 3, false, [2]).now) === "junk-p,junk-s" && at(lottery, 3, false, [2]).next?.quality === 30);
  const finished = preview(lottery).finished;
  ok("the finished item leaves the remedy out", finished.quality === 20 && !keys(finished).includes("junk"));
  ok("the finished shield leaves the sanctify gamble out", !preview("shield_armour_fracture").finished.sanctified);
  ok("the showcase names a remedy step", showcaseStage(preview("helmet_tiara_es"), 2).label.includes("only if step 1 missed"));
  ok("the showcase names an optional step", showcaseStage(preview("shield_armour_fracture"), 11).label.includes("optional"));
}

/** Across every recipe: a failed step never shows a hit, and a carried miss is where the next starts. */
function everyRecipe(): void {
  const hitAsFailed: string[] = [];
  const dropped: string[] = [];
  for (const recipe of RECIPES) {
    const total = flattenGuide(recipe.guide).length;
    for (let step = 1; step <= total; step++) {
      const failed = at(recipe.key, step, true);
      if (failed.next !== null && !failed.missed) hitAsFailed.push(`${recipe.key} ${step}`);
      const miss = preview(recipe.key).steps.find((s) => s.step === step && s.kind !== "afterMiss")?.miss;
      if (!miss || step === total) continue;
      const after = at(recipe.key, step + 1, false, [step]);
      if (!after.now || !sameItem(after.now, miss)) dropped.push(`${recipe.key} ${step}`);
    }
  }
  ok("no failed step shows the success item", hitAsFailed.length === 0, hitAsFailed.join(", "));
  ok("continue anyway keeps the missed item", dropped.length === 0, dropped.join(", "));
}

const affix = (target: number | null): PlanItemSource["steps"][number]["after"]["affixes"][number] => ({
  side: "prefix",
  kind: "explicit",
  target,
  alt: null,
  unrevealed: false,
});

function planPaths(): void {
  const click = { do: "click" };
  const plan: PlanItemSource = {
    base: { name: "Gold Ring", itemClass: "Rings", ilvl: 80 },
    targets: [],
    bill: [],
    guide: { goal: "", shopping: "", marketCheck: "", brick: "", phases: [{ title: "a", steps: [click] }, { title: "b", steps: [click, click] }] },
    steps: [
      { after: { rarity: "Magic", quality: 0, catalyst: null, affixes: [affix(null)] } },
      { after: { rarity: "Rare", quality: 0, catalyst: null, affixes: [affix(null), affix(null)] } },
    ],
  };
  const items = planStepItems(plan);
  const first = items({ idx: 0, failed: false, misses: [] });
  ok("the first plan step has no item before it", first?.now === null && first.next?.rarity === "Magic");
  const mid = items({ idx: 2, failed: false, misses: [] });
  ok("a later click of a part says the window is the part's start", mid?.nowLabel === "before this part" && mid.nextLabel === "after this part" && mid.now?.rarity === "Magic");
  const failed = items({ idx: 1, failed: true, misses: [] });
  ok("a failed plan step draws no success", failed?.next === null && failed.nowLabel === "before this part");
  const carried = items({ idx: 2, failed: false, misses: [2] });
  ok("a carried plan miss is said, not guessed", carried?.next === null && carried.nowLabel === "before the miss at step 2" && carried.note !== null);
}

function diffAndSession(): void {
  const base = preview("shield_armour_fracture");
  const before = showcaseStage(base, 5).shown;
  const fractured = showcaseStage(base, 6).shown;
  const diff = diffItems(before, fractured);
  ok("a line that changes origin counts as new", diff.fresh.has("LocalIncreasedPhysicalDamageReductionRating10") && diff.gone.length === 0);
  const chaos = diffItems(fractured, showcaseStage(base, 7).shown);
  ok("removed and added lines are told apart", chaos.gone.length === 3 && chaos.fresh.size === 1);
  ok("sameItem sees only visible differences", sameItem(before, before) && !sameItem(before, fractured));
  const saved = serializeScreen("k", { kind: "step", idx: 2, failed: false, misses: [2] });
  const restored = parseStoredScreen(saved, "k", 5);
  ok("a saved session keeps its misses", restored.ok && restored.screen?.kind === "step" && restored.screen.misses?.join() === "2");
  ok("a session saved without misses still loads", parseStoredScreen('{"key":"k","screen":{"kind":"step","idx":1,"failed":false}}', "k", 5).ok);
}

console.log("Item states along a craft");
helmetPaths();
otherPaths();
everyRecipe();
planPaths();
diffAndSession();

console.log(failures === 0 ? "\nALL PASSED" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
