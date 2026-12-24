import { comparePatch } from "../core/tools/bossEv/schema";
import { PATCH_VERSION_RE } from "../sources/patchNotes/contracts";

/** Patch version labels and the shape of stored note text. Pure, no node imports. */

/** "1.0.0C" → "1.0.0c"; null for a label that is not a version (e.g. "thread-123"). */
export function normalizeVersion(text: string): string | null {
  const version = text.trim().toLowerCase();
  return PATCH_VERSION_RE.test(version) ? version : null;
}

export const compareVersions = comparePatch;

/**
 * What can follow a version: its next hotfix letter (letters start at "b"), the next patch and the
 * next minor version.
 */
export function nextCandidates(version: string): string[] {
  const letter = /[a-z]$/.test(version) ? version.slice(-1) : "";
  const numeric = letter ? version.slice(0, -1) : version;
  const [major = 0, minor = 0, patch = 0] = numeric.split(".").map(Number);
  const nextLetter = letter === "" ? "b" : letter === "z" ? null : String.fromCharCode(letter.charCodeAt(0) + 1);
  return [
    ...(nextLetter === null ? [] : [`${numeric}${nextLetter}`]),
    `${major}.${minor}.${patch + 1}`,
    `${major}.${minor + 1}.0`,
  ];
}

/** Markers of the canonical note text the mirror stores; pasted text may use neither. */
export const HEADING_MARK = "## ";
export const ITEM_MARK = "• ";
const BULLET = /^(\s*)(?:[•●▪◦*-]|\d+[.)])\s+(.*)$/;

export interface NoteLine {
  text: string;
  /** null = a paragraph, else the nesting level of a list item. */
  depth: number | null;
}

export interface NoteSection {
  heading: string | null;
  lines: NoteLine[];
}

/**
 * Note text split for reading. Marked text uses its heading marks; in pasted text with bullets a
 * line without one is a heading, and text with no marks at all stays one plain block.
 */
export function sectionsOf(text: string): NoteSection[] {
  const rows = text.split(/\r?\n/).filter((row) => row.trim().length > 0);
  const marked = rows.some((row) => row.startsWith(HEADING_MARK));
  const bulleted = rows.some((row) => BULLET.test(row));
  const sections: NoteSection[] = [];
  const last = (): NoteSection => {
    if (sections.length === 0) sections.push({ heading: null, lines: [] });
    return sections[sections.length - 1]!;
  };
  for (const row of rows) {
    const bullet = BULLET.exec(row);
    if (row.startsWith(HEADING_MARK)) sections.push({ heading: row.slice(HEADING_MARK.length).trim(), lines: [] });
    else if (bullet) last().lines.push({ text: bullet[2]!.trim(), depth: Math.floor(bullet[1]!.length / 2) });
    else if (!marked && bulleted) sections.push({ heading: row.trim(), lines: [] });
    else last().lines.push({ text: row.trim(), depth: null });
  }
  return sections;
}

/** The hotfix sections of one version, in page order: "1.0.1 Hotfix", "1.0.1 Hotfix 2", … */
export function hotfixLabels(version: string, lines: readonly string[]): string[] {
  const escaped = version.replace(/\./g, "\\.");
  const heading = new RegExp(`^(?:## )?(${escaped} hotfix(?: \\d+)?)$`, "i");
  return lines.flatMap((line) => {
    const match = heading.exec(line.trim());
    return match ? [match[1]!] : [];
  });
}
