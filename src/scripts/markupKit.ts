/* Server-renders components for markup tests. tsx compiles JSX to React.createElement and Node
 * cannot load image imports, so both are provided before the first component is required. Import
 * this module first, then `require` the components under test. */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";

Object.assign(globalThis, { React });
for (const ext of [".webp", ".png"]) {
  require.extensions[ext] = (mod: NodeJS.Module, filename: string) => {
    mod.exports = { __esModule: true, default: { src: filename, width: 1, height: 1 } };
  };
}

export const markup = (element: React.ReactElement): string => renderToStaticMarkup(element);

/** Visible text of some markup: tags out, entities for quotes and ampersands back. */
export const textOf = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
