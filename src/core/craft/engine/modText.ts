/** Comparing modifier texts from the catalog, from a case and from a player. */

const NUMBER = /\(?[+-]?\d+(\.\d+)?(-\d+(\.\d+)?)?\)?/g;

/** "Adds (7-10) to (13-19) Physical Damage" and "Adds # to # Physical Damage" read the same. */
export const template = (text: string): string =>
  text.toLowerCase().replaceAll("\n", " / ").replace(NUMBER, "#").replaceAll("+#", "#").replace(/\s+/g, " ").trim();

/** The lines of a modifier, each as a template. */
export const linesOf = (text: string): string[] => template(text).split(" / ");

/** The lowest roll of every number in one line of a text, in order. */
export const lowRolls = (line: string): number[] => (line.match(NUMBER) ?? []).map((n) => Number(/\d+(\.\d+)?/.exec(n)![0]));

const withoutNumbers = (text: string): string => text.replace(/\(?\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?\))?/g, "#").replaceAll("\n", " / ");

/** What a second line about the Companion adds to the first. */
const forCompanion = (line: string): string => (line.startsWith("Companions have") ? ", also for Companions" : ", more with your Companion near");

const lineName = (line: string): string => line.replace(/^Adds # to # /, "flat ").replace(/^(Gain|Grants) # /, "").replace(/[+-]?#%? (increased |to |of )?/g, "");

/** A mod in a player's words, for all of its tiers: "Attack Speed", "flat Fire Damage". */
export function modName(text: string): string {
  const [first, ...rest] = withoutNumbers(text).split(" / ");
  const more = rest.map((line) => (line.includes("Companion") ? forCompanion(line) : ` and ${lineName(line)}`));
  return `${lineName(first!)}${more.join("")}`;
}
