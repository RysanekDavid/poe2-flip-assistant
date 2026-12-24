/** RePoE data versions look like "1.0.1.2.2"; the first three parts are the game patch players know. */
const VERSION_RE = /^\d+(?:\.\d+){2,}$/;

function partsOf(version: string): number[] {
  if (!VERSION_RE.test(version)) throw new Error(`not a game data version: ${JSON.stringify(version)}`);
  return version.split(".").map(Number);
}

/** Numeric, part by part ("1.0.10" is newer than "1.0.9"); a missing part counts as 0. */
export function compareDataVersions(a: string, b: string): number {
  const left = partsOf(a);
  const right = partsOf(b);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

export function gamePatchOf(version: string): string {
  return partsOf(version).slice(0, 3).join(".");
}
