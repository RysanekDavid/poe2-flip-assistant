/**
 * Two results can differ only in whether an unwanted mod keeps a wanted one out. A line that names no
 * such mod would then seem to fit as well, so on those sides the harmless mods say that they block nothing.
 */

export type Sides = ReadonlySet<string>;

const BLOCKING = /(prefix|suffix)(?:es)?(?: \([^)]*\))? (?:blocking (?!no wanted)|in the way of )/g;

/** The sides on which these lines name a mod that keeps a wanted one out. */
export const blockingSides = (texts: readonly string[]): Sides => new Set(texts.flatMap((text) => [...text.matchAll(BLOCKING)].map((m) => m[1]!)));
