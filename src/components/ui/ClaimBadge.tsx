"use client";

import { ExternalLink, Info } from "lucide-react";
import { CLAIM_LABEL, CLAIM_MEANING, isUnsettledClaim, type Claim } from "../../lib/claim";
import { HoverCard } from "./HoverCard";

const BASE = "inline-flex cursor-help items-center rounded text-xs font-normal focus-visible:outline focus-visible:outline-1";
const SETTLED = `${BASE} -m-1.5 p-1.5 align-middle text-neutral-500 hover:text-neutral-300 focus-visible:outline-neutral-400`;
const UNSETTLED = `${BASE} border px-1.5 border-amber-400/40 text-amber-300 hover:text-amber-200 focus-visible:outline-amber-400/70`;

/** Host + path is what a reader needs to recognise a source; the full URL stays in the href. */
function shortUrl(url: string): string {
  const { host, pathname } = new URL(url);
  return `${host.replace(/^www\./, "")}${pathname === "/" ? "" : pathname}`;
}

function ClaimCard({ claim, titleId }: { claim: Claim; titleId: string }) {
  return (
    <div className="space-y-2">
      <div id={titleId} className="font-semibold text-neutral-50">
        {CLAIM_LABEL[claim.v]}
      </div>
      <p className="text-xs leading-5 text-neutral-400">{CLAIM_MEANING[claim.v]}</p>
      {claim.note && <p className="leading-6 text-neutral-200">{claim.note}</p>}
      {claim.src.length > 0 ? (
        <ul className="space-y-1 border-t border-line pt-2">
          {claim.src.map((url) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-xs text-neutral-400 hover:text-amber-200">
                {shortUrl(url)} <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-t border-line pt-2 text-xs text-neutral-400">No source cited.</p>
      )}
    </div>
  );
}

/**
 * How well a fact is backed; hover or tap for the sources and the note. A settled fact gets a bare
 * "i"; only an unverified or disputed one is labelled, in amber, because that one needs checking.
 */
export function ClaimBadge({ claim }: { claim: Claim }) {
  const unsettled = isUnsettledClaim(claim.v);
  return (
    <HoverCard
      triggerClassName={unsettled ? UNSETTLED : SETTLED}
      trigger={
        <>
          <span className="sr-only">evidence: {!unsettled && CLAIM_LABEL[claim.v]}</span>
          {unsettled ? CLAIM_LABEL[claim.v] : <Info aria-hidden className="h-3.5 w-3.5" />}
        </>
      }
    >
      {(titleId) => <ClaimCard claim={claim} titleId={titleId} />}
    </HoverCard>
  );
}
