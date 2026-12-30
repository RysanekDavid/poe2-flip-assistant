import { comboFor, type AffixSide, type CatalogMod, type CraftCatalog } from "../../tools/craftmoves/catalog";
import { essencesFor } from "../../tools/planner/essenceOutcomes";
import { alloysFor } from "../../tools/planner/alloyOutcomes";
import type { ClassSpec, TargetSpec } from "./target";
import type { Lich } from "./types";
import { addsDamage } from "./weaponRolls";
import { MissingWeightsError, type ClassWeights } from "./weights";

/** Turns a target + the catalog's real mod pool + a weight table into the classes the engine rolls. */

export interface Tier {
  modId: string;
  level: number;
  weight: number;
  classId: string;
}

export interface Family {
  id: string;
  side: AffixSide;
  groups: readonly string[];
  /** Set for desecrated-only families, which no ordinary orb can roll. */
  lich: Lich | null;
  /** Lowest modifier level first, only tiers the item level reaches. */
  tiers: readonly Tier[];
}

export type ClassRole = "key" | "accepted" | "blocker" | "neutral";

export interface ModClass {
  id: string;
  label: string;
  side: AffixSide;
  role: ClassRole;
  /** Blockers: the wanted class that can't land while this one is there. */
  blocks?: string;
  /** Unwanted classes: only the Well of Souls offers these. A player tells them from ordinary mods by their name. */
  lich?: true;
  spec: ClassSpec | null;
}

/** A guaranteed, crafted modifier: essence or alloy. */
export interface Write {
  itemId: string;
  label: string;
  kind: "greater" | "perfect" | "alloy";
  modId: string;
  classId: string;
  side: AffixSide;
  level: number;
  groups: readonly string[];
}

export const isWanted = (c: ModClass): boolean => c.role === "key" || c.role === "accepted";

export interface CompiledTarget {
  spec: TargetSpec;
  /** The table it was compiled from, untouched: the simulator reads its own pool from it. */
  weights: ClassWeights;
  classes: ReadonlyMap<string, ModClass>;
  families: readonly Family[];
  writes: readonly Write[];
  /** Class of any mod this item can carry; crafted-only mods included. */
  classOf: (modId: string) => string;
  /** Unwanted classes none of whose mods adds physical damage: they never matter to a price. */
  inert: ReadonlySet<string>;
  /** Weights this pool took from the "inferred" part of the table. */
  inferredMods: readonly string[];
}

interface Classifier {
  classes: Map<string, ModClass>;
  /** Mod group -> the wanted class that needs it free. */
  relevantGroups: ReadonlyMap<string, string>;
  split: number;
}

const matches = (c: ClassSpec, family: string, modId: string, m: CatalogMod): boolean =>
  c.side === m.side && (c.modIds.includes(modId) || (c.families.includes(family) && !m.craftedOnly && m.level >= c.minLevel && m.level <= c.maxLevel));

const neutralId = (side: AffixSide, level: number, split: number): string => `n${side[0]}${level >= split ? 1 : 0}`;
/** Lich mods are apart from ordinary ones: they are always modifier level 65, which Whittling looks at. */
const lichNeutralId = (side: AffixSide): string => `l${side[0]}`;

function neutralClasses(split: number): Array<[string, ModClass]> {
  return (["prefix", "suffix"] as const).flatMap((side) => [
    [lichNeutralId(side), { id: lichNeutralId(side), side, role: "neutral", lich: true, spec: null, label: `an unwanted lich ${side}` }] as [string, ModClass],
    ...[0, split].map((level): [string, ModClass] => {
      const id = neutralId(side, level, split);
      return [id, { id, side, role: "neutral", spec: null, label: `an unwanted ${side} (modifier level ${level === 0 ? `below ${split}` : `${split}+`})` }];
    }),
  ]);
}

const LICH_TAGS: ReadonlyArray<[string, Lich]> = [["amanamu_mod", "amanamu"], ["kurgal_mod", "kurgal"], ["ulaman_mod", "ulaman"]];
const isLichMod = (m: CatalogMod): boolean => LICH_TAGS.some(([tag]) => m.tags.includes(tag));

/** Class of one mod. Mods that block the same wanted class share one blocker class. */
function classify(cl: Classifier, spec: TargetSpec, family: string, modId: string, m: CatalogMod): string {
  const named = spec.classes.find((c) => matches(c, family, modId, m));
  if (named) return named.id;
  const lich = isLichMod(m);
  if (!m.groups.some((g) => cl.relevantGroups.has(g))) return lich ? lichNeutralId(m.side) : neutralId(m.side, m.level, cl.split);
  const blocked = [...cl.relevantGroups].filter(([g]) => m.groups.includes(g)).map(([, classId]) => classId)[0]!;
  const id = `x${lich ? "l" : ""}${m.side[0]}${blocked}`;
  if (!cl.classes.has(id)) cl.classes.set(id, { id, side: m.side, role: "blocker", blocks: blocked, ...(lich ? { lich } : {}), spec: null, label: `a ${lich ? "lich " : ""}${m.side} that blocks "${cl.classes.get(blocked)!.label}"` });
  return id;
}

/** Families of a class; more than one without a shared group means the class hides which one landed. */
function isAggregate(c: ClassSpec, cat: CraftCatalog, mods: ReadonlyMap<string, readonly string[]>): boolean {
  const groupSets = [...c.families.map((f) => mods.get(f) ?? []), ...c.modIds.map((id) => cat.mods[id]?.groups ?? [])];
  const [first = [], ...rest] = groupSets;
  return !first.some((g) => rest.every((r) => r.includes(g)));
}

function relevantGroups(spec: TargetSpec, cat: CraftCatalog, familyGroups: ReadonlyMap<string, readonly string[]>): Map<string, string> {
  const out = new Map<string, string>();
  for (const c of spec.classes) {
    if (isAggregate(c, cat, familyGroups)) continue;
    const crafted = c.modIds.length > 0 || essenceWritesInto(c, spec, cat);
    if (c.role !== "key" && !crafted) continue;
    for (const f of c.families) for (const g of familyGroups.get(f) ?? []) if (!out.has(g)) out.set(g, c.id);
    for (const id of c.modIds) for (const g of cat.mods[id]?.groups ?? []) if (!out.has(g)) out.set(g, c.id);
  }
  return out;
}

const essenceWritesInto = (c: ClassSpec, spec: TargetSpec, cat: CraftCatalog): boolean =>
  essencesFor(spec.itemClass).some((r) => {
    const m = cat.mods[r.modId];
    return m != null && matches(c, m.family, r.modId, m);
  });

function lichOf(m: CatalogMod, modId: string): Lich {
  const hit = LICH_TAGS.find(([tag]) => m.tags.includes(tag));
  if (!hit) throw new Error(`craft engine: desecrated mod ${modId} names no lich`);
  return hit[1];
}

interface BuildCtx {
  cat: CraftCatalog;
  spec: TargetSpec;
  weights: ClassWeights;
  wantedScale: number;
  cl: Classifier;
}

function buildFamily(b: BuildCtx, id: string, side: AffixSide, pool: Record<string, number>, lich: boolean): Family | null {
  const ids = Object.entries(pool).filter(([, level]) => level <= b.spec.ilvl).sort((x, y) => x[1] - y[1]);
  const first = ids[0] ? b.cat.mods[ids[0][0]] : undefined;
  if (!first || !ids[0]) return null;
  const tiers = ids.map(([modId, level]): Tier => {
    const classId = classify(b.cl, b.spec, id, modId, b.cat.mods[modId]!);
    if (lich) return { modId, level, weight: 1, classId };
    const weight = b.weights.weightOf(modId);
    if (weight == null) throw new MissingWeightsError(`the weight table has no entry for ${modId} on ${b.spec.itemClass}. The engine does not guess odds`);
    return { modId, level, classId, weight: weight * (isWanted(b.cl.classes.get(classId)!) ? b.wantedScale : 1) };
  });
  return { id, side, groups: first.groups, lich: lich ? lichOf(first, ids[0][0]) : null, tiers };
}

function buildWrites(b: BuildCtx): Write[] {
  const rows = [...essencesFor(b.spec.itemClass), ...alloysFor(b.spec.itemClass)];
  return rows.flatMap((r): Write[] => {
    const m = b.cat.mods[r.modId];
    if (!m || m.level > b.spec.ilvl) return [];
    if (r.tier !== "greater" && r.tier !== "perfect" && r.tier !== "alloy") return [];
    return [{ itemId: r.essenceId, label: r.label, kind: r.tier, modId: r.modId, classId: classify(b.cl, b.spec, m.family, r.modId, m), side: m.side, level: m.level, groups: m.groups }];
  });
}

export interface CompileInput {
  cat: CraftCatalog;
  spec: TargetSpec;
  weights: ClassWeights;
  /** Multiplies the weights of key and accepted mods; ½ and 2 are the engine's close-call test. */
  wantedScale?: number;
}

export function compileTarget({ cat, spec, weights, wantedScale = 1 }: CompileInput): CompiledTarget {
  if (weights.itemClass !== spec.itemClass) throw new Error(`craft engine: weights are for ${weights.itemClass}, the target is a ${spec.itemClass}`);
  const combo = comboFor(cat, spec.itemClass, spec.base);
  if (!combo) throw new Error(`craft engine: ${spec.base} (${spec.itemClass}) is not in the craft catalog`);
  const familyGroups = new Map([...Object.entries(combo.prefix), ...Object.entries(combo.suffix)].map(([f, tiers]) => [f, cat.mods[Object.keys(tiers)[0]!]!.groups] as const));
  for (const c of spec.classes) for (const f of c.families) if (!familyGroups.has(f)) throw new Error(`craft engine: class ${c.id} names family ${f}, which ${spec.base} can't roll`);
  for (const c of spec.classes) for (const id of c.modIds) if (!cat.mods[id]) throw new Error(`craft engine: class ${c.id} names unknown mod ${id}`);
  const classes = new Map<string, ModClass>(spec.classes.map((c) => [c.id, { id: c.id, label: c.label, side: c.side, role: c.role, spec: c }]));
  for (const [id, c] of neutralClasses(spec.whittleSplit)) classes.set(id, c);
  const cl: Classifier = { classes, relevantGroups: relevantGroups(spec, cat, familyGroups), split: spec.whittleSplit };
  const b: BuildCtx = { cat, spec, weights, wantedScale, cl };
  const ordinary = (["prefix", "suffix"] as const).flatMap((side) => Object.entries(combo[side]).map(([id, pool]) => buildFamily(b, id, side, pool, false)));
  const lich = Object.entries(combo.desecrated).map(([id, pool]) => buildFamily(b, id, cat.mods[Object.keys(pool)[0]!]!.side, pool, true));
  const families = [...ordinary, ...lich].filter((f): f is Family => f != null);
  const writes = buildWrites(b);
  const byMod = new Map<string, string>([...families.flatMap((f) => f.tiers.map((t) => [t.modId, t.classId] as const)), ...writes.map((w) => [w.modId, w.classId] as const)]);
  return {
    spec,
    weights,
    classes,
    families,
    writes,
    inert: new Set([...classes.values()].filter((c) => !isWanted(c)).map((c) => c.id).filter((id) => !families.some((f) => f.tiers.some((x) => x.classId === id && addsDamage(cat.mods[x.modId]!))))),
    classOf: (modId) => {
      const id = byMod.get(modId);
      if (!id) throw new Error(`craft engine: ${modId} can't be on a ${spec.base} of item level ${spec.ilvl}`);
      return id;
    },
    inferredMods: families.filter((f) => f.lich == null).flatMap((f) => f.tiers).filter((t) => weights.inferred(t.modId)).map((t) => t.modId),
  };
}
