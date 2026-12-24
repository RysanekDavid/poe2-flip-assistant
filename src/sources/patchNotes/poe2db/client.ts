import type { ConditionalHeaders } from "../contracts";
import { PATCH_ACCEPT_LANGUAGE, readBoundedBody, type HttpFetcher } from "../client";
import { poe2dbPageUrl } from "./contracts";

const REQUEST_TIMEOUT_MS = 15_000;
/** The launch notes page is a few hundred kB; anything near this size is not a notes page. */
const MAX_PAGE_BYTES = 3_000_000;

/** The site refused us: stop the run and wait before asking again. */
export class Poe2dbBlockedError extends Error {
  public constructor(public readonly status: number, public readonly retryAfterMs: number | null) {
    super(`poe2db answered HTTP ${status}`);
    this.name = "Poe2dbBlockedError";
  }
}

export type Poe2dbResponse =
  | { status: 200; html: string; etag: string | null; lastModified: string | null }
  | { status: 304 }
  | { status: 404 };

/** Retry-After in seconds or as an HTTP date; null when absent or unreadable. */
function retryAfterMs(value: string | null, nowMs: number): number | null {
  if (value === null) return null;
  const ms = /^\d+$/.test(value) ? Number(value) * 1_000 : Date.parse(value) - nowMs;
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

export async function fetchPoe2dbPage(
  version: string,
  contact: string,
  conditional: ConditionalHeaders,
  fetcher: HttpFetcher = fetch,
): Promise<Poe2dbResponse> {
  const identifyingContact = contact.trim();
  if (!identifyingContact) throw new Error("DATA_SOURCE_CONTACT or POE_CONTACT is required for poe2db requests");
  const headers = new Headers({
    Accept: "text/html",
    "Accept-Language": PATCH_ACCEPT_LANGUAGE,
    "User-Agent": `POE2TradeChecker/0.1 (+${identifyingContact})`,
  });
  if (conditional.etag) headers.set("If-None-Match", conditional.etag);
  if (conditional.lastModified) headers.set("If-Modified-Since", conditional.lastModified);
  const response = await fetcher(poe2dbPageUrl(version), {
    method: "GET",
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (response.status === 304) return { status: 304 };
  if (response.status === 404) return { status: 404 };
  if (response.status === 403 || response.status === 429) {
    throw new Poe2dbBlockedError(response.status, retryAfterMs(response.headers.get("retry-after"), Date.now()));
  }
  if (response.status !== 200) throw new Error(`poe2db ${version}: HTTP ${response.status}`);
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("text/html")) throw new Error(`poe2db ${version}: unexpected content type ${contentType || "missing"}`);
  const body = await readBoundedBody(response, MAX_PAGE_BYTES);
  return {
    status: 200,
    html: new TextDecoder("utf-8", { fatal: false }).decode(body),
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
  };
}
