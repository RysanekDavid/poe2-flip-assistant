"use client";

import { Button } from "../ui/Button";
import { PageHeader } from "../ui/PageHeader";
import { TAB_ICONS } from "../shell/tabIcons";
import { useTabRoute } from "../shell/useTabRoute";

/**
 * Stands where the planner was. Its route was chosen by cost under equal mod weights and base
 * prices that were not live, so even the steps without their numbers were not safe to follow.
 */
export function PlannerNotice() {
  const { go } = useTabRoute();
  return (
    <>
      <PageHeader title="Craft" purpose="The planner is off while its calculation is rebuilt." art={TAB_ICONS.craft.src} />
      <div className="space-y-3 rounded-lg border border-line bg-neutral-950/60 p-4 text-sm text-neutral-300">
        <p>
          It treated every mod as equally likely, which made rare mods look far easier to hit than they are, and its base
          prices were not live. Its costs, its routes and its advice on which base to buy could not be trusted.
        </p>
        <p>Until it is back:</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => go("craft", "modpool")}>
            Mod pool: every mod a base can roll
          </Button>
          <Button onClick={() => go("craft", "moves")}>Craft moves: next steps for an item you have</Button>
        </div>
      </div>
    </>
  );
}
