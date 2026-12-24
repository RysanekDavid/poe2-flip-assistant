/*
 * The other direction of craftPreviewRules: not "is this change possible" but "is a change missing".
 * A guide step that spends something, or says what to do on a failure, must show it in the preview
 * or say why there is nothing to show.
 */
import type { GuideStep } from "../core/craftRecipes";
import type { PreviewOps, PreviewStep } from "../core/craftPreview/schema";

/** Quality and sockets the item already has, so a step that only tops them up is not a gap. */
export type Held = Pick<PreviewOps, "quality" | "sockets">;

const OPS = ["rarity", "add", "remove", "fracture", "quality", "catalyst", "sockets", "augments", "corrupt", "sanctify"] as const;

const changes = (ops: PreviewOps): boolean => OPS.some((key) => ops[key] !== undefined);

const CATALYST_QUALITY = "the catalyst quality";

/** A catalysing omen spends the quality in the same slam, so no catalyst quality is left to show. */
const expectedFor = (mats: readonly string[]): typeof EXPECTED => {
  const consumed = mats.some((m) => m.includes("catalysing"));
  return EXPECTED.filter((e) => mats.some((m) => e.mat.test(m)) && !(consumed && e.what === CATALYST_QUALITY));
};

/** A material that can only do one thing, and the change it therefore leaves on the item. */
const EXPECTED: ReadonlyArray<{ mat: RegExp; shows: (ops: PreviewOps) => boolean; what: string }> = [
  { mat: /^(scrap|whetstone|etcher|vaal-.*-infuser)$/, shows: (o) => o.quality !== undefined, what: "quality" },
  { mat: /^artificers$/, shows: (o) => o.sockets !== undefined, what: "a socket" },
  { mat: /(-rune$|-rune-of-|^(kolrs-hunt|katlas-gloom|astrids-creativity)$)/, shows: (o) => o.augments !== undefined, what: "the augment" },
  { mat: /-catalyst$/, shows: (o) => o.quality !== undefined && o.catalyst !== undefined, what: CATALYST_QUALITY },
  { mat: /^fracturing-orb$/, shows: (o) => o.fracture !== undefined, what: "the fracture" },
  { mat: /^omen-of-putrefaction$/, shows: (o) => o.corrupt === true, what: "the corruption" },
  { mat: /^omen-of-sanctification$/, shows: (o) => o.sanctify === true, what: "the sanctification" },
  { mat: /(transmutation|augmentation|regal|exalted|chaos-orb|essence-of|jawbone|collarbone|-rib$|alloy|liquid)/, shows: (o) => o.add !== undefined, what: "a new modifier" },
];

/** Quality and sockets a later step would repeat, or a gear the start already has, are not missing. */
const alreadyThere = (what: string, held: Held): boolean =>
  (what === "quality" && (held.quality ?? 0) > 0) || (what === "a socket" && (held.sockets ?? 0) > 0);

function deltaProblems(step: GuideStep, delta: PreviewStep | undefined, held: Held): string[] {
  const mats = (step.mats ?? []).map((m) => m.id);
  if (mats.length === 0) return [];
  if (!delta || !changes(delta)) return delta?.unchanged ? [] : ["spends materials but the preview shows no change and gives no `unchanged` reason"];
  if (delta.unchanged) return ["is marked `unchanged` but changes the item"];
  const missing = expectedFor(mats)
    .filter((e) => !e.shows(delta) && !alreadyThere(e.what, held))
    .map((e) => `spends a material that leaves ${e.what}, which the preview does not show`);
  const leftOver = mats.some((m) => m.includes("catalysing")) && (held.quality ?? 0) > 0 && delta.quality !== 0;
  return leftOver ? [...missing, "spends a catalysing omen but keeps the quality it consumes"] : missing;
}

function missProblems(step: GuideStep, delta: PreviewStep | undefined): string[] {
  if (delta?.miss && delta.noMiss) return ["has both a miss and a `noMiss` reason"];
  if (!step.onFail || delta?.miss || delta?.noMiss) return [];
  return ["has a failure note but neither a miss nor a `noMiss` reason"];
}

export function coverageProblems(step: GuideStep, delta: PreviewStep | undefined, held: Held): string[] {
  return [...deltaProblems(step, delta, held), ...missProblems(step, delta)];
}
