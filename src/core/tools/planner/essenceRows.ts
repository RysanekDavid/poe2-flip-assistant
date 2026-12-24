import type { PlannerClass } from "../../../lib/tools/plannerClasses";
import type { EssenceWrite } from "./types";

/** The row shape every curated crafted-mod table shares (essences, alloys). */

export interface EssenceOutcomeRow {
  essenceId: string;
  label: string;
  itemClass: PlannerClass;
  modId: string;
  /** The modifier text as poe2db words it (em-dash ranges normalised to "-"). */
  poe2dbText: string;
  tier: EssenceWrite["tier"];
  source: string;
}

const DB = "https://poe2db.tw/us/";

/** [item class, catalog mod id, poe2db text] — one class row of a curated writer. */
export type ClassRow = [EssenceOutcomeRow["itemClass"], string, string];

/** A writer's per-class rows, citing its poe2db page (shared with alloyOutcomes.ts). */
export function rows(essenceId: string, label: string, tier: EssenceWrite["tier"], page: string, perClass: ClassRow[]): EssenceOutcomeRow[] {
  return perClass.map(([itemClass, modId, poe2dbText]) => ({ essenceId, label, itemClass, modId, poe2dbText, tier, source: `${DB}${page}` }));
}
