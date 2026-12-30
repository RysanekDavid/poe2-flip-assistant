/** An item class in the singular: "Bows" is one bow. */

const SINGULAR: Readonly<Record<string, string>> = {
  "Body Armours": "Body Armour",
  Boots: "Boots",
  Gloves: "Gloves",
  Quarterstaves: "Quarterstaff",
  Staves: "Staff",
};

export const singular = (itemClass: string): string => SINGULAR[itemClass] ?? itemClass.replace(/s$/, "");
