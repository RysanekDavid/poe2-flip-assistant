import { tradeSearchUrl } from "../../../lib/tradeLink";
import type { PlanDocument } from "../engine/planDocument";
import { baseSpec, WEAPON_STATS } from "../pricing/specs";

/**
 * The trade site search for each base a plan says to buy: the same search its price came from, so
 * the player sees the listings the number was read off. Nothing is requested here.
 */

type Start = PlanDocument["starts"][number];

const PHYSICAL = /^\(\d+-\d+\)% increased Physical Damage$/;

function queryOf(start: Start): ReturnType<typeof baseSpec>["query"] | null {
  const { item, base, ilvl } = start;
  if (item.rarity === "normal") return baseSpec({ baseType: base, rarity: "normal", ilvlMin: ilvl }).query;
  const wanted = item.mods.filter((m) => m.kind === "mod" && m.wanted);
  const [mod] = wanted;
  // a search that asks for less than the plan does would send the player after the wrong item
  if (item.rarity !== "magic" || wanted.length !== 1 || mod?.kind !== "mod") return null;
  if (mod.boughtMinimum === undefined || !PHYSICAL.test(mod.options[0]?.text ?? "")) return null;
  return baseSpec({ baseType: base, rarity: "magic", ilvlMin: ilvl, stats: [{ id: WEAPON_STATS.physicalPct, min: mod.boughtMinimum }] }).query;
}

export function baseLinks(doc: PlanDocument): Record<string, string> {
  return Object.fromEntries(
    doc.starts.flatMap((start) => {
      const query = start.owned ? null : queryOf(start);
      return query ? [[start.id, tradeSearchUrl(doc.league, query)] as const] : [];
    }),
  );
}
