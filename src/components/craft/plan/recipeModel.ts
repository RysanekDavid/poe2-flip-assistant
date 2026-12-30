import type { DocStep, PlanDocument } from "../../../core/craft/engine/planDocument";
import { unsteady, type AssumedPrice } from "./assumedModel";
import { missingNext } from "./figures";
import type { NumberedStep, Stop } from "./stepModel";

/** The usual route in one line, the way a player would tell it to a friend. */

const STOP_WORD: Record<Stop, string> = {
  sell: "sell",
  drop: "drop it",
  use: "keep it",
  "new-base": "sell, take a new base",
  "buy-finished": "buy it finished",
};

/** Omens are named: a player has to own the one the step means. */
function phrase(step: DocStep, assumed: readonly AssumedPrice[]): string {
  const { materials, label } = step.action!;
  const said = materials.map((m) => m.label).join(" + ") || label;
  return unsteady(assumed).some((a) => materials.some((m) => m.id === a.id)) ? `${said} (price is a guess)` : said;
}

/** Selling at once gives up so little here that the next step is a choice, not a must. */
const CLOSE_SHARE = 0.2;

function maySell(step: DocStep): boolean {
  const sell = step.alternatives.find((a) => a.id === "sell");
  return sell !== undefined && step.sellNow !== null && sell.worse <= CLOSE_SHARE * step.sellNow;
}

/** A route that does not reach a stop says why, so it never reads as the whole craft. */
function openEnd(last: DocStep | undefined): string[] {
  if (!last?.action) return [];
  const missing = missingNext(last);
  if (missing && missing.share >= 0.5) return [`then mostly ${missing.labels[0]}: this plan has no step for it yet`];
  return ["then it depends on the roll"];
}

/** A reveal belongs to its bone, so it is not named. */
export function recipeOf(route: readonly NumberedStep[], mode: PlanDocument["mode"], assumed: readonly AssumedPrice[] = []): string {
  const parts: string[] = [];
  for (const [i, { step }] of route.entries()) {
    if (!step.action) {
      const stop = step.stop ?? "sell";
      parts.push(mode === "goal" && stop === "new-base" ? "take a new base" : STOP_WORD[stop]);
      break;
    }
    if (step.action.kind === "reveal") continue;
    if (maySell(step)) {
      const rest = route.slice(i).filter(({ step: s }) => s.action && s.action.kind !== "reveal" && s.action.kind !== "reforge");
      parts.push(`sell, or one more chance with ${rest.map(({ step: s }) => phrase(s, assumed)).join(", then ")}`);
      break;
    }
    parts.push(phrase(step, assumed));
  }
  return [...parts, ...openEnd(route.at(-1)?.step)].join(" → ");
}
