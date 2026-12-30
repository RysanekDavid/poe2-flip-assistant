/* Checks that hold for every step of every plan. The page tests run them on made-up steps;
 * CRAFT_PLANS_CHECK_DIR runs them over a folder of real plans, which the repo does not ship. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chosenStart } from "../components/craft/plan/answerModel";
import { withBlockedNames } from "../components/craft/plan/blockedNames";
import { boughtFloor } from "../components/craft/plan/boughtFloor";
import { contextOf } from "../components/craft/plan/docItemView";
import { stepsHolding, wantedOf } from "../components/craft/plan/follow/modSearch";
import { choicesOf, isCut, nameOf, shortMod, textsOf, type Choice } from "../components/craft/plan/follow/walkText";
import { resultRows } from "../components/craft/plan/resultModel";
import { PlanDocumentSchema, type DocItem, type DocStep, type PlanDocument } from "../core/craft/engine/planDocument";

// the two fixed phrases go first, so that a sentence keeps everything after them
const STATED = / blocking no wanted mod| in the way of (?:a )?wanted ones?| blocking [^·]*?(?= or |$)/g;
const MENTION = /(one|two|three|four|five|six) unwanted (prefix|suffix)(?:es)?( \([^)]*\))?/g;
const NUMBERS = ["one", "two", "three", "four", "five", "six"];
const SPEAKS = /(prefix|suffix)(?:es)?(?: \([^)]*\))? (?:blocking (?!no wanted)|in the way of )/g;
const UNSTATED = /unwanted (?:desecrated |lich )?(prefix|suffix)(?![a-z]*(?: \([^)]*\))? (?:blocking|in the way))/g;
/** The engine's own way of saying that what it has not named blocks nothing. */
const SAYS_NONE = /no other one in the way/i;

/** A sentence without what its mods block, "one suffix and one suffix" read as the two they are. */
function plainly(part: string): string {
  const bare = part.replace(STATED, "").replace(/^(desecrated |lich )?(prefix|suffix)/, "unwanted $&");
  const total = new Map<string, number>();
  for (const [, n, side, flags] of bare.matchAll(MENTION)) total.set(`${side}${flags ?? ""}`, (total.get(`${side}${flags ?? ""}`) ?? 0) + NUMBERS.indexOf(n!) + 1);
  return total.size === 0 ? bare : `${bare.replace(MENTION, "").replace(/( and )+/g, " and ")}${JSON.stringify([...total].sort())}`;
}

/** What a line says apart from what its mods block, one entry for each way of reading its "or"s. */
function readings(choice: Choice): string[] {
  const whole = [...(choice.change?.added ?? []).map((p) => `+${p}`), ...(choice.change?.removed ?? []).map((p) => `-${p}`), ...(choice.now?.split(" · ") ?? []), choice.words ?? "", choice.reads ?? ""];
  return whole.reduce<string[]>((lines, part) => lines.flatMap((line) => part.split(" or unwanted ").map((one) => `${line}|${plainly(one)}`)), [""]);
}

/** A mod of a side that some line says is blocked, with nothing said about what it blocks. */
function silent(choice: Choice, sides: ReadonlySet<string>): boolean {
  // what went out is gone: the line says of blocking what the item then holds
  const held = [...(choice.change?.added ?? []), choice.now ?? "", choice.words ?? ""];
  return held.some((text) => !SAYS_NONE.test(text) && [...text.matchAll(UNSTATED)].some((m) => sides.has(m[1]!)));
}

/** Pairs of lines that a player could both take for his item although they lead to different actions. */
export function bothFit(choices: readonly Choice[]): string[] {
  const found: string[] = [];
  choices.forEach((a, i) => {
    for (const b of choices.slice(i + 1)) {
      if (a.next.stepId === b.next.stepId && a.next.stop === b.next.stop) continue;
      const other = new Set(readings(b));
      if (!readings(a).some((line) => other.has(line))) continue;
      const sides = new Set([...textsOf(a), ...textsOf(b)].flatMap((t) => [...t.matchAll(SPEAKS)].map((m) => m[1]!)));
      // what came in and what went out are not the same line, though the words in them are
      const shown = (c: Choice): string => JSON.stringify([c.change, c.now, c.words, c.reads]);
      if (shown(a) === shown(b) || silent(a, sides) || silent(b, sides)) found.push(`${textsOf(a).join(" ")} / ${textsOf(b).join(" ")}`);
    }
  });
  return found;
}

export function choicesIn(doc: PlanDocument, step: DocStep): Choice[] {
  const context = contextOf(doc, chosenStart(doc)!);
  const byId = new Map(doc.plan!.steps.map((s) => [s.id, s]));
  return choicesOf(step, resultRows(step, byId, context), context.floor);
}

type Mod = DocStep["item"]["mods"][number];

/** One unwanted mod a line says the item has: blocking one of these; null is nothing, "some" an unnamed one, "any" is not said. */
interface Claim {
  sides: ReadonlySet<string>;
  blocks: ReadonlySet<string | null> | "any";
  /** True where the line allows a wanted mod in its place. */
  optional: boolean;
}

const CLAIM = /^(?:(\d+) )?unwanted (?:desecrated |lich )?(prefix|suffix)(?:es)?(?: \([^)]*\))?(?: blocking (.+?)| (in the way of a wanted one))?(?: \(fractured\))?$/;

/** The claims of one part of a line, its "or"s read as one mod that may be any of them; none for a wanted mod. */
function claimsOf(part: string): Claim[] {
  const all = part.split(/ or (?!better\b)/);
  const read = all.flatMap((one) => CLAIM.exec(one) ?? []).length === 0 ? [] : all.map((one) => CLAIM.exec(one));
  const unwanted = read.filter((m) => m !== null);
  const [first] = unwanted;
  if (!first) return [];
  const blocks = unwanted.map((m) => (m[4] !== undefined ? "some" : m[3] === undefined ? "any" : m[3] === "no wanted mod" ? null : m[3]));
  const claim: Claim = {
    sides: new Set(unwanted.map((m) => m[2]!)),
    blocks: blocks.includes("any") ? "any" : new Set(blocks as Array<string | null>),
    optional: unwanted.length < read.length,
  };
  return Array.from({ length: Number(first[1] ?? 1) }, () => claim);
}

const fits = (claim: Claim, mod: Mod): boolean =>
  mod.kind === "mod" && !mod.wanted && claim.sides.has(mod.side) && (claim.blocks === "any" || claim.blocks.has(mod.blocks === null ? null : shortMod(mod.blocks)) || (mod.blocks !== null && claim.blocks.has("some")));

/** Whether each claim can have a mod of its own; with `whole`, whether that also leaves no mod unsaid. */
function placed(claims: readonly Claim[], mods: readonly Mod[], whole: boolean): boolean {
  const [claim, ...rest] = claims;
  if (!claim) return !whole || mods.length === 0;
  return (claim.optional && placed(rest, mods, whole)) || mods.some((mod, i) => fits(claim, mod) && placed(rest, mods.filter((_, k) => k !== i), whole));
}

/** An item as it reads apart from what its unwanted mods block. */
const apartFromBlocking = (item: DocItem): string =>
  item.mods
    .map((m) => (m.kind === "mod" ? [m.side, m.wanted ? m.label : "unwanted", m.crafted, m.desecrated, m.fractured].join() : `${m.kind},${m.side}`))
    .sort()
    .join("|");

/**
 * The items a line speaks of that the document shows: this step's own results that lead there, and
 * those the situation holds that read the same but for blocking. Others came there another way.
 */
function itemsUnder(doc: PlanDocument, step: DocStep, next: Choice["next"]): DocItem[] {
  if (next.stepId === null) return step.outcomes.filter((o) => o.next.stepId === null && o.next.label === next.label && next.stop !== null).map((o) => o.item);
  const own = step.outcomes.filter((o) => o.next.stepId === next.stepId).map((o) => o.item);
  const reached = doc.plan!.steps.flatMap((s) => s.outcomes.filter((o) => o.next.stepId === next.stepId).map((o) => o.item));
  const all = [...doc.plan!.steps.filter((s) => s.id === next.stepId).map((s) => s.item), ...reached];
  const shapes = new Set(own.map(apartFromBlocking));
  return shapes.size === 0 ? all : [...own, ...all.filter((item) => shapes.has(apartFromBlocking(item)))];
}

/** Lines that some item under them shows to be false in what they say about unwanted mods. */
export function contradicted(doc: PlanDocument, step: DocStep): string[] {
  return choicesIn(doc, step).flatMap((choice) => {
    const now = (choice.now?.split(" \u00b7 ") ?? []).flatMap(claimsOf);
    const added = (choice.change?.added ?? []).flatMap(claimsOf);
    // an item written without some of its mods says nothing about them
    const items = itemsUnder(doc, step, choice.next).filter((item) => !isCut(step, item));
    const unwanted = (item: DocItem): Mod[] => item.mods.filter((m) => m.kind === "mod" && !m.wanted);
    const bad = items.find((item) => !placed(added, unwanted(item), false) || (choice.now !== null && !placed(now, unwanted(item), true)));
    return bad ? [`${choice.now ?? textsOf(choice).join(" ")} is not true of ${bad.label}`] : [];
  });
}

/** The steps a player cannot reach by ticking the wanted mods their item has. */
export function unfound(doc: PlanDocument): string[] {
  const plan = doc.plan!;
  const wanted = wantedOf(doc, plan);
  const floor = boughtFloor(doc);
  return plan.steps.flatMap((step) => {
    const names = new Set(step.item.mods.flatMap((m) => (m.kind === "mod" && m.wanted ? [nameOf(m, floor)] : [])));
    const picked = wanted.filter((w) => names.has(w.name));
    return stepsHolding(doc, plan, picked, new Set([step.item.rarity])).includes(step) ? [] : [step.id];
  });
}

export function testRealPlans(dir: string): void {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  assert.ok(files.length > 0, `no plan in ${dir}`);
  for (const file of files) {
    const doc = withBlockedNames(PlanDocumentSchema.parse(JSON.parse(readFileSync(join(dir, file), "utf8"))));
    const repeated = (doc.plan?.steps ?? []).filter((s) => new Set(s.choose?.map((c) => c.name)).size < (s.choose?.length ?? 0) && s.choose!.every((c) => c.name)).map((s) => s.id);
    assert.deepEqual(repeated, [], `${file}: two options of a list carry one name`);
    const alike = (doc.plan?.steps ?? []).filter((s) => s.action).flatMap((s) => bothFit(choicesIn(doc, s)).map((pair) => `${s.id}: ${pair}`));
    assert.deepEqual(alike.slice(0, 3), [], `${file}: ${alike.length} pairs of lines read as if both fit`);
    const untrue = (doc.plan?.steps ?? []).filter((s) => s.action).flatMap((s) => contradicted(doc, s).map((line) => `${s.id}: ${line}`));
    assert.deepEqual(untrue.slice(0, 5), [], `${file}: ${untrue.length} lines are not true of an item under them`);
    const lost = doc.plan ? unfound(doc) : [];
    assert.deepEqual(lost.slice(0, 5), [], `${file}: ${lost.length} steps cannot be found by their mods`);
    console.log(`real plans: ${file}, ${doc.plan?.steps.length ?? 0} steps, every one found by its mods, no two lines both fit, none untrue of its items`);
  }
}
