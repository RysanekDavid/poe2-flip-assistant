import type { PatchCardData } from "../../lib/patchesContract";
import { ReviewNote } from "./ReviewNote";

const LICENSE_URL = "https://creativecommons.org/licenses/by-nc-sa/3.0/";
const LINK_CLASS = "text-sky-300 hover:text-sky-200 hover:underline";

const link = (href: string, text: string) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
    {text}
  </a>
);

/** Attribution the wiki licence asks for, what the wiki has beyond our text, and the review state. */
export function PatchCardFooter({ card }: { card: PatchCardData }) {
  const { main, newerOnWiki, wikiUrl } = card;
  const fromWiki = main.textSource === "poe2db" && main.textUrl !== null;
  const newer = newerOnWiki.length > 0 && wikiUrl !== null;
  if (!fromWiki && !newer && !main.review) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2 text-xs text-neutral-400">
      <span>
        {fromWiki && (
          <>
            Text from {link(main.textUrl!, "poe2db.tw")}, a community copy of the official notes ({link(LICENSE_URL, "CC BY-NC-SA 3.0")}).
          </>
        )}
        {newer && (
          <>
            {" "}
            Newer on {link(wikiUrl!, "poe2db.tw")}: {newerOnWiki.join(", ")}.
          </>
        )}
      </span>
      <ReviewNote patch={main} />
    </div>
  );
}
