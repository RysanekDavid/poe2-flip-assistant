import { GameImg } from "./GameImg";

export type ItemArtSize = 4 | 5 | 6 | 8 | 12;

// Literal class names so Tailwind's content scan keeps them.
const SIZE_CLASS: Record<ItemArtSize, string> = {
  4: "h-4 w-4",
  5: "h-5 w-5",
  6: "h-6 w-6",
  8: "h-8 w-8",
  12: "h-12 w-12",
};

interface ItemArtProps {
  src: string | null;
  size: ItemArtSize;
  /** Empty (decorative) by default — the item name is almost always printed next to the art. */
  alt?: string;
  /** The item's base type, when known. */
  baseName?: string | null;
}

/**
 * Game art for a row. A missing or broken image degrades to a neutral box of the same size so a
 * column of rows never jumps.
 */
export function ItemArt({ src, size, alt = "", baseName = null }: ItemArtProps) {
  const box = SIZE_CLASS[size];
  const empty = `inline-block shrink-0 rounded bg-neutral-800 ${box}`;
  return (
    <GameImg
      src={src}
      baseName={baseName}
      alt={alt}
      className={`inline-block shrink-0 object-contain ${box}`}
      fallback={alt ? <span role="img" aria-label={alt} className={empty} /> : <span aria-hidden className={empty} />}
    />
  );
}
