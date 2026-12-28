import { MIN_GROUP, type CraftDemandFile, type RecipeDemand } from "./schema";

/**
 * "Hot for Titan": at least this share of a class wears what the recipe makes. A class plays several
 * builds, so about one in seven already means a whole build relies on the item.
 */
export const HOT_SHARE = 15;

/** Classes the recipe's item is hot for, hottest first. */
export function hotClasses(demand: RecipeDemand | null): string[] {
  return Object.entries(demand?.byAscendancy ?? {})
    .filter(([, worn]) => worn.share >= HOT_SHARE)
    .sort(([a, x], [b, y]) => y.share - x.share || (a < b ? -1 : 1))
    .map(([name]) => name);
}

/** What the Craft tab says about the data behind the badge. */
export interface HotInfo {
  classes: string[];
  league: string;
  to: string; // last day the characters were read
  minLevel: number;
}

export function hotInfo(file: CraftDemandFile): HotInfo {
  const { league, to, minLevel } = file.meta;
  return { classes: file.ascendancies.filter((a) => a.sample >= MIN_GROUP).map((a) => a.name), league, to, minLevel };
}
