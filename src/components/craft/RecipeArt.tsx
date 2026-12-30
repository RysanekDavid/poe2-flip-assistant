import { HoverCard } from "../ui/HoverCard";
import { ClassGlyph } from "../ui/item/itemArt";
import { ItemWindow } from "../ui/item/ItemWindow";
import type { RecipeView } from "./craftView";
import { GameImg } from "../ui/GameImg";

const FRAME = "flex h-14 w-14 shrink-0 items-center justify-center rounded-md border bg-neutral-900";

/** The finished item's art on a recipe row; hover, focus or tap shows its item window. */
export function RecipeArt({ r, liveIcon }: { r: RecipeView; liveIcon: string | null }) {
  const item = r.preview?.finished ?? null;
  // nothing to open until the previews arrive; the showcase says why if they never do
  if (!item) return <span className={`${FRAME} border-neutral-800`}><GameImg src={liveIcon} className="max-h-12 max-w-12 object-contain" /></span>;
  return (
    <HoverCard
      bare
      openOnFocus
      width={340}
      triggerClassName={`${FRAME} cursor-help border-amber-900/60 hover:border-amber-500/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400`}
      trigger={
        <>
          <GameImg
            src={liveIcon}
            baseName={item.baseName}
            className="max-h-12 max-w-12 object-contain"
            fallback={<ClassGlyph itemClass={item.itemClass} className="h-8 w-8" />}
          />
          <span className="sr-only">show the finished item of {r.label}</span>
        </>
      }
    >
      {(titleId) => (
        <>
          <span id={titleId} className="sr-only">
            finished item of {r.label}
          </span>
          <ItemWindow item={item} liveIcon={liveIcon} />
        </>
      )}
    </HoverCard>
  );
}
