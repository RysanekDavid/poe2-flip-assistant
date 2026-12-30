import { ExternalLink } from "lucide-react";

/** Opens the official trade site with the search the price came from. */
export function TradeSearch({ url }: { url: string | undefined }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded text-sm text-sky-300 underline underline-offset-2 hover:text-sky-200">
      Find one on the trade site
      <ExternalLink aria-hidden className="h-3.5 w-3.5" />
    </a>
  );
}
