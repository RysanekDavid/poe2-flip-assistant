import { HoverCard } from "../ui/HoverCard";
import { ClassGlyph, itemArtSrc } from "../ui/item/itemArt";
import { ItemWindow } from "../ui/item/ItemWindow";
import type { RecipeView } from "./craftView";

/** The finished item's art on a recipe row; hover, focus or tap shows its item window. */
export function RecipeArt({ r, liveIcon }: { r: RecipeView; liveIcon: string | null }) {
  const item = r.preview.finished;
  const src = itemArtSrc(item.baseName, liveIcon);
  return (
    <HoverCard
      bare
      openOnFocus
      width={340}
      triggerClassName="flex h-14 w-14 shrink-0 cursor-help items-center justify-center rounded-md border border-amber-900/60 bg-neutral-900 hover:border-amber-500/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
      trigger={
        <>
          {src ? <img src={src} alt="" className="max-h-12 max-w-12 object-contain" /> : <ClassGlyph itemClass={item.itemClass} className="h-8 w-8" />}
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
