"use client";

import { POESESSID_IS, POESESSID_STORED, POESESSID_USE } from "../../lib/poesessidWording";
import { ConnectTradeButton } from "../settings/ConnectTradeButton";
import { Panel } from "../ui/Panel";
import { StepList, type Step } from "../ui/StepList";

const STEPS: readonly Step[] = [
  { id: "cookie", body: "Paste your POESESSID in Settings (it says where to find it)" },
  { id: "account", body: "Add your account name, like Name#1234" },
  { id: "read", body: "Come back here and press Read stash" },
];

/** Both Stash tools need the same first step, so both show it the same way until it is done. */
export function ConnectStash() {
  return (
    <Panel title="Connect your account first">
      <div className="grid justify-items-start gap-4">
        <StepList label="How to connect your stash" steps={STEPS} />
        <ConnectTradeButton />
        <p className="text-sm text-neutral-400">
          {POESESSID_IS} {POESESSID_STORED} {POESESSID_USE}
        </p>
      </div>
    </Panel>
  );
}
