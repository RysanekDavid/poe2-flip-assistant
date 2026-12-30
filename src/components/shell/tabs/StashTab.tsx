"use client";

import { BalancePanel } from "../../wealth/BalancePanel";
import { ConnectStash } from "../../wealth/ConnectStash";
import { SellPanel } from "../../wealth/SellPanel";
import { useBalance } from "../../wealth/useBalance";
import { useReadStash, type ReadMessage } from "../../wealth/useReadStash";
import { Button } from "../../ui/Button";
import { PageHeader } from "../../ui/PageHeader";
import { TAB_ICONS } from "../tabIcons";
import { useTabRoute } from "../useTabRoute";

const HEADER = {
  worth: { title: "Net worth", purpose: "What your public stash is worth now, this session and over time." },
  sell: { title: "Sell", purpose: "What to sell now, what to list or reprice, and what to hold, from your last stash read." },
} as const;

const LEGEND =
  "Read stash = one trade search on your account + up to 10 fetches: currency and priced items in your PUBLIC tabs " +
  "(private tabs are invisible to trade). Read-only — nothing is ever listed, bought or whispered for you.";

const TONE: Record<ReadMessage["tone"], string> = { ok: "text-neutral-400", warn: "text-amber-300", bad: "text-bad" };

/** Stash (Wealth until 2026-10-01): net worth (tool=worth) and the Sell column (tool=sell), both fed by one Read stash. */
export function StashTab() {
  const { tool } = useTabRoute();
  const stash = useReadStash();
  const balance = useBalance(stash.version);
  const loading = balance.data === null && balance.error === null;
  // only a known "no" replaces the read button with the connect steps
  const notConnected = balance.data?.stashEnabled === false;
  const sell = tool === "sell";
  const { title, purpose } = sell ? HEADER.sell : HEADER.worth;
  return (
    <>
      <PageHeader
        title={title}
        purpose={purpose}
        legend={LEGEND}
        art={TAB_ICONS.stash.src}
        action={
          notConnected ? undefined : (
            <Button variant="primary" onClick={stash.read} disabled={stash.busy || loading} title="1 trade search + up to 10 fetches">
              {stash.busy ? "Reading…" : "Read stash"}
            </Button>
          )
        }
      />
      {stash.msg && (
        <p role={stash.msg.tone === "bad" ? "alert" : "status"} className={`text-sm ${TONE[stash.msg.tone]}`}>
          {stash.msg.text}
        </p>
      )}
      {balance.error && <p role="alert" className="text-sm text-bad">Net worth unavailable: {balance.error}</p>}
      {notConnected && <ConnectStash />}
      {sell ? <SellPanel reloadKey={stash.version} notConnected={notConnected} /> : <BalancePanel balance={balance} />}
    </>
  );
}
