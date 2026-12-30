import type { ReactNode } from "react";

/**
 * A wide table on a phone scrolls sideways in its own box instead of widening the page. Its head
 * goes static there: a shell-offset sticky head would float over the rows. From md up the page
 * scrolls and the head stays sticky, so there is no scroll box. `relative` makes the box the
 * containing block of the rows' sr-only (absolute) text, which otherwise escapes the clip.
 */
export function PhoneScroll({ children }: { children: ReactNode }) {
  return <div className="relative min-w-0 max-md:overflow-x-auto max-md:[&_th]:static">{children}</div>;
}
