"use client";

import { useState, type ReactNode } from "react";
import { artSources } from "../../lib/gameArt";

interface GameImgProps {
  src: string | null;
  /** The item's base type, when known: its art is found even if no `src` came with the item. */
  baseName?: string | null;
  className: string;
  /** Empty (decorative) by default: the item name is almost always printed next to the art. */
  alt?: string;
  title?: string;
  /** Drawn when no source loads, so a broken image is never shown. */
  fallback?: ReactNode;
}

/**
 * One game icon: our own copy first, then the remote original, then the fallback. Plain <img>: the
 * art comes at arbitrary sizes, which next/image would need a remotePatterns entry per CDN for.
 */
export function GameImg({ src, baseName = null, className, alt = "", title, fallback = null }: GameImgProps) {
  const sources = artSources(src, baseName);
  const key = sources.join("|");
  // Keyed by the sources, so a recycled row that gets new art starts over instead of staying empty.
  const [failed, setFailed] = useState<{ key: string; count: number }>({ key, count: 0 });
  const count = failed.key === key ? failed.count : 0;
  const current = sources[count];
  if (current === undefined) return <>{fallback}</>;
  const next = () => setFailed({ key, count: count + 1 });
  return (
    <img
      key={current}
      // an image that failed before hydration never fires onError in React
      ref={(el) => {
        if (el?.complete && el.naturalWidth === 0 && el.currentSrc !== "") next();
      }}
      src={current}
      alt={alt}
      title={title}
      loading="lazy"
      onError={next}
      className={className}
    />
  );
}
