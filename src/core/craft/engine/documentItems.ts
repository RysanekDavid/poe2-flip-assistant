import { comboFor, type AffixSide, type CraftCatalog } from "../../tools/craftmoves/catalog";
import { isWanted, type CompiledTarget } from "./compile";
import type { DocItem, DocMod } from "./planDocument";
import { describeItem, unwantedText } from "./report";
import { openOn, SIDES, slotInfo } from "./state";
import type { BoneTier, EngineState, SlotInfo, SlotToken } from "./types";

/** Turns the engine's items into the ones a plan document describes. */

type DocTier = Extract<DocMod, { kind: "mod" }>["options"][number];

const BONE: Record<BoneTier, "gnawed" | "preserved" | "ancient"> = { g: "gnawed", p: "preserved", a: "ancient" };
const RARITY = { N: "normal", M: "magic", R: "rare" } as const;

export interface ItemWriter {
  item: (s: EngineState) => DocItem;
  mod: (side: AffixSide, token: SlotToken) => DocMod;
  /** A mod in words that fit no mod of another class: what a player looks for among the options of a reveal. */
  optionName: (token: SlotToken) => string;
  /** Every mod of a class, from any source, best first. */
  tiersOf: (classId: string) => DocTier[];
}

type ModInfo = Extract<SlotInfo, { kind: "mod" }>;

export function itemWriter(cat: CraftCatalog, t: CompiledTarget): ItemWriter {
  const combo = comboFor(cat, t.spec.itemClass, t.spec.base)!;
  const rank = new Map([...Object.values(combo.prefix), ...Object.values(combo.suffix)].flatMap((pool) =>
    Object.entries(pool).sort((a, b) => b[1] - a[1]).map(([id], i) => [id, i + 1] as const)));
  const tier = (modId: string): DocTier => {
    const m = cat.mods[modId]!;
    return { modId, text: m.text, name: m.name, level: m.level, tier: rank.get(modId) ?? null };
  };
  const rolled = (classId: string, lich: boolean): string[] => t.families.filter((f) => lich || f.lich == null).flatMap((f) => f.tiers).filter((x) => x.classId === classId).map((x) => x.modId);
  const written = (classId: string): string[] => t.writes.filter((w) => w.classId === classId).map((w) => w.modId);
  const list = (ids: readonly string[]): DocTier[] => [...new Set(ids)].map(tier).sort((a, b) => b.level - a.level);

  const ofMod = (side: AffixSide, i: ModInfo): DocMod => {
    const c = t.classes.get(i.classId)!;
    const flags = { crafted: i.crafted, fractured: i.locked, desecrated: i.desecrated };
    // a neutral class is most of the pool: its members say nothing about the item
    const options = c.role === "neutral" ? [] : list(i.crafted ? written(i.classId) : rolled(i.classId, i.desecrated));
    const wanted = isWanted(c);
    return { kind: "mod", side, label: wanted ? c.label : unwantedText(c), wanted, blocks: c.blocks ? t.classes.get(c.blocks)!.label : null, options, ...flags };
  };
  const mod = (side: AffixSide, token: SlotToken): DocMod => {
    const i = slotInfo(token);
    if (i.kind === "mark") return { kind: "mark", side, label: "Forgemark, not reforged yet", minModLevel: i.floor };
    if (i.kind === "unrevealed") return { kind: "unrevealed", side, label: "unrevealed desecrated mod", bone: BONE[i.bone], lich: i.lich };
    return ofMod(side, i);
  };
  const optionName = (token: SlotToken): string => {
    const i = slotInfo(token);
    if (i.kind !== "mod") throw new Error(`craft engine: a reveal offers no ${i.kind}`);
    const c = t.classes.get(i.classId)!;
    if (isWanted(c)) return c.label;
    return `${unwantedText(c)}${c.blocks ? ` that blocks "${t.classes.get(c.blocks)!.label}"` : ""}`;
  };
  const item = (s: EngineState): DocItem => ({
    rarity: RARITY[s.rarity],
    label: describeItem(t, s),
    mods: SIDES.flatMap((side) => s[side].tokens.map((token) => mod(side, token))),
    open: { prefix: openOn(s, "prefix"), suffix: openOn(s, "suffix") },
    freeSockets: s.sockets,
    craftedLimit: s.craftedCap,
  });
  return { item, mod, optionName, tiersOf: (classId) => list([...rolled(classId, true), ...written(classId)]) };
}
