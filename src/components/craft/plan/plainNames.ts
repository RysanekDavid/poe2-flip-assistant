/** The engine names some mods the way the trade site does, with "#" for the numbers. */

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const bare = (text: string): string => text.replace(/\+?#%? to (#%? )?/g, "").replace(/\+?#%? /g, "");

/** Without "flat", added physical damage reads the same as the % mod, and the two are different mods. */
const flat = (text: string): string => text.replace(/Adds # to # Physical Damage/g, "flat Physical Damage");

/** "Adds # to # Fire Damage" reads "Adds Fire Damage". A name without "#" is already words. */
export function plainName(label: string): string {
  if (!label.includes("#")) return label;
  // a companion's line only repeats the first; any other second line is half of what the mod does
  const [first, ...rest] = flat(label).split(" / ");
  return capital(bare([first!, ...rest.filter((line) => !line.includes("Companion"))].join(" and ")));
}

/** The engine's wording inside its own sentences: numbers as words, no "#" and no square brackets. */
export const readable = (text: string): string =>
  bare(flat(text).replace(/Adds # to # (\w+) Damage/g, "$1 Damage"))
    .replace(/\[([^\]]+)\]/g, "($1)")
    .replace(/\b(normal|magic|rare): /g, "$1 item: ");

/** The engine's sentence on when a step applies, in the words an item shows. */
export const ruleText = (rule: string): string => capital(readable(rule).replace("with exactly these wanted mods: ", "with only these wanted mods: "));
