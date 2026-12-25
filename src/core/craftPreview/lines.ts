import type { PreviewLine } from "./schema";

/** Short constructors so the preview data files read as item tooltips, not object literals. */

type Extra = { target?: boolean };

export const mod = (id: string, extra: Extra = {}): PreviewLine => ({ id, mod: id, ...extra });
export const target = (id: string): PreviewLine => ({ id, mod: id, target: true });
export const essence = (id: string): PreviewLine => ({ id, mod: id, origin: "crafted" });
export const desecrated = (id: string, extra: Extra = { target: true }): PreviewLine => ({ id, mod: id, origin: "desecrated", ...extra });
export const fractured = (id: string): PreviewLine => ({ id, mod: id, origin: "fractured" });
export const runeMod = (id: string, extra: Extra = { target: true }): PreviewLine => ({ id, runeMod: id, ...extra });

export const junkP = (id = "junk-p"): PreviewLine => ({ id, junk: "prefix" });
export const junkS = (id = "junk-s"): PreviewLine => ({ id, junk: "suffix" });
export const fracturedJunkP = (id: string): PreviewLine => ({ id, junk: "prefix", origin: "fractured" });
export const hiddenP = (id = "hidden-p"): PreviewLine => ({ id, hidden: "prefix" });
export const hiddenS = (id = "hidden-s"): PreviewLine => ({ id, hidden: "suffix" });
