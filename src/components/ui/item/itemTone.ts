/**
 * The one colour map for item text in the app: the game's own tooltip colours, lifted where the
 * original fails 4.5:1 on the near-black tooltip (unique brown). Every item renderer takes from
 * here — do not spell an item colour anywhere else.
 */

export const RARITY_TONE = {
  Normal: { name: "text-[#c8c8c8]", sub: "text-neutral-300", border: "border-neutral-600/70", header: "from-[#2c2c2c] via-[#1a1a1a]", rule: "via-neutral-400/50" },
  Magic: { name: "text-[#8888ff]", sub: "text-[#aaaaff]", border: "border-indigo-800/80", header: "from-[#1d1d42] via-[#121226]", rule: "via-indigo-400/50" },
  Rare: { name: "text-[#ffff77]", sub: "text-[#ffff77]/75", border: "border-amber-900/80", header: "from-[#3a2a14] via-[#1c140b]", rule: "via-amber-500/50" },
  Unique: { name: "text-[#d9823b]", sub: "text-[#e0a070]", border: "border-orange-900/80", header: "from-[#3a1f0c] via-[#1d1108]", rule: "via-orange-500/50" },
} as const;
export type Rarity = keyof typeof RARITY_TONE;

export const MOD_TONE = {
  explicit: "text-[#8888ff]",
  implicit: "text-[#8888ff]",
  crafted: "text-[#b4b4ff]",
  fractured: "text-[#a29162]",
  desecrated: "text-[#c9a0ff]",
  rune: "text-[#b4b4ff]",
  junk: "text-neutral-400 italic",
  hidden: "text-[#c9a0ff] italic",
} as const;
export type ModTone = keyof typeof MOD_TONE;

/** "Rare" from a trade listing's rarity word; anything unknown reads as Normal. */
export const rarityOf = (value: string | null): Rarity => (value !== null && value in RARITY_TONE ? (value as Rarity) : "Normal");
