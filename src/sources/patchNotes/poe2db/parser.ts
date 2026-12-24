import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import { HEADING_MARK, hotfixLabels, ITEM_MARK } from "../../../lib/patchVersions";
import { assertEnglishText } from "../language";

/*
 * Strict reader of one poe2db version page: only the notes block, as plain text. The page is an
 * untrusted wiki mirror, so anything that is not clearly the notes of the requested version (a
 * navigation page, a stub, an error page, another version) is rejected rather than stored.
 */

/** The longest real page (the 1.0.0 launch notes) is far below this. */
const MAX_TEXT_CHARS = 1_000_000;
const HEADING_TAGS: ReadonlySet<string> = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const LIST_TAGS = "ul, ol";

export interface Poe2dbNotes {
  version: string;
  /** "1.0.1 Patch Notes" or "Content Update 1.0.0". */
  title: string;
  headings: string[];
  /** Every text line in page order, headings included: what the summary model reads. */
  lines: string[];
  /** The same lines with heading and bullet marks: what the reader sees, by section. */
  bodyText: string;
  hotfixes: string[];
}

interface Line {
  kind: "heading" | "item" | "text";
  depth: number;
  text: string;
}

type Selection = ReturnType<CheerioAPI>;

const clean = (value: string): string => value.replace(/\s+/g, " ").trim();

export function parsePoe2dbPage(html: string, version: string): Poe2dbNotes {
  const $ = cheerio.load(html);
  const content = $("#markContent");
  if (content.length !== 1) throw new Error(`poe2db ${version}: the page has no notes block`);
  content.find("style, script").remove();
  content.find("br").replaceWith(" "); // a line break must not glue two words together
  const title = clean(content.children("h1").first().text());
  const expected = [`${version} Patch Notes`, `Content Update ${version}`].map((t) => t.toLowerCase());
  if (!expected.includes(title.toLowerCase())) {
    throw new Error(`poe2db ${version}: the notes block is titled "${title.slice(0, 80)}"`);
  }
  if (!clean($("title").first().text()).toLowerCase().startsWith(title.toLowerCase())) {
    throw new Error(`poe2db ${version}: page title and notes heading disagree`);
  }
  const all: Line[] = [];
  collect($, content, all);
  const lines = all.slice(1); // the leading h1 is the title checked above
  if (!lines.some((line) => line.kind === "item")) throw new Error(`poe2db ${version}: no change list on the page`);
  const bodyText = lines.map(format).join("\n");
  if (bodyText.length > MAX_TEXT_CHARS) throw new Error(`poe2db ${version}: notes text exceeds ${MAX_TEXT_CHARS} characters`);
  assertEnglishText(bodyText, `poe2db ${version}`);
  const headings = lines.filter((line) => line.kind === "heading").map((line) => line.text);
  return { version, title, headings, lines: lines.map((line) => line.text), bodyText, hotfixes: hotfixLabels(version, headings) };
}

function format(line: Line): string {
  if (line.kind === "heading") return `${HEADING_MARK}${line.text}`;
  return line.kind === "item" ? `${"  ".repeat(line.depth)}${ITEM_MARK}${line.text}` : line.text;
}

function push(out: Line[], kind: Line["kind"], text: string, depth = 0): void {
  const value = clean(text);
  if (value) out.push({ kind, depth, text: value });
}

/** Block elements in document order; an element of an unknown kind still contributes its text. */
function collect($: CheerioAPI, parent: Selection, out: Line[]): void {
  parent.contents().each((_index, node) => {
    if (node.type === "text") return push(out, "text", $(node).text());
    if (node.type !== "tag") return;
    const element = $(node);
    if (HEADING_TAGS.has(node.name)) push(out, "heading", element.text());
    else if (node.name === "ul" || node.name === "ol") collectList($, element, 0, out);
    else if (node.name === "table") element.find("tr").each((_i, row) => push(out, "text", $(row).children().map((_j, cell) => clean($(cell).text())).get().join(" | ")));
    else if (element.find(LIST_TAGS).length > 0) collect($, element, out);
    else push(out, "text", element.text());
  });
}

/** One line per list item with its own text; nested items follow, one level deeper. */
function collectList($: CheerioAPI, list: Selection, depth: number, out: Line[]): void {
  list.children().each((_index, node) => {
    const element = $(node);
    if (!element.is("li")) return push(out, "item", element.text(), depth);
    const own = element.clone();
    own.find(LIST_TAGS).remove();
    push(out, "item", own.text(), depth);
    element.find(LIST_TAGS).filter((_i, nested) => $(nested).parentsUntil(element).filter(LIST_TAGS).length === 0)
      .each((_i, nested) => collectList($, $(nested), depth + 1, out));
  });
}
