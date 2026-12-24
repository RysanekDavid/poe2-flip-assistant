import { useCallback, useState } from "react";
import { assertOk, describeError, warnOnFailure } from "../../lib/clientWarn";
import { dataUpdatesResponseSchema, type DataUpdate } from "../../lib/gameDataContract";
import { useVisiblePoll } from "../../lib/useVisiblePoll";

const ROUTE = "/api/patches/data-updates";
// The poller looks for a new data version every few hours.
const POLL_MS = 30 * 60_000;

export function useDataUpdates() {
  const [updates, setUpdates] = useState<DataUpdate[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fetch(ROUTE, { cache: "no-store" })
      .then(async (response) => {
        setUpdates(dataUpdatesResponseSchema.parse(await assertOk(response, ROUTE).json()).updates);
        setError(null);
      })
      .catch((e: unknown) => {
        warnOnFailure("[patches] data updates")(e);
        setError(describeError(e));
      });
  }, []);
  useVisiblePoll(load, POLL_MS);
  return { updates, error, reload: load };
}
