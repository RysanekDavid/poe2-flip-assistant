"use client";

import { scannerBlockedReason, type CraftScanner } from "../../lib/craftScannerContract";

/** With no priced recipe at all, the page is a column of "—": say what the scanner last reported. */
function unpricedReason(s: CraftScanner): string {
  if (s.lastTickAt == null) return "No recipe has been scanned yet — the first scan runs a few minutes after the poller starts.";
  return s.lastError ? `No recipe is priced yet. The last scan failed: ${s.lastError}` : "No recipe is priced yet — the scanner prices one recipe per tick.";
}

/** Why recipes show no EV. Material prices stay live: they come from the exchange, not the scanner. */
export function ScannerBanner({ scanner, unpriced }: { scanner: CraftScanner; unpriced: boolean }) {
  const reason = scannerBlockedReason(scanner) ?? (unpriced ? unpricedReason(scanner) : null);
  if (!reason) return null;
  return (
    <p role="status" className="mb-3 rounded-md border border-amber-400/40 bg-amber-950/20 px-3 py-2 text-sm text-amber-300">
      {reason} <span className="text-neutral-400">Material prices are still live from the exchange.</span>
    </p>
  );
}
