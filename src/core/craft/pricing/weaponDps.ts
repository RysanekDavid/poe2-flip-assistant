/**
 * Physical DPS exactly as the trade site's filter computes it, so a crafted weapon is valued on
 * the same number buyers search by.
 *
 * Checked on 223 listed Warmonger and Obliterator bows (2026-12-29), recomputed from base, mods and
 * runes against the site's own `item.extended.pdps`; every one is met within 0.5% (display rounding):
 * - a weapon under 20% quality is shown as if it had 20%; one above 20% keeps its own quality;
 * - quality multiplies the finished damage, it does not add to the % increased mods;
 * - runes count as socketed: their % increased physical damage adds to the mods', and an empty
 *   socket counts as nothing.
 */
export interface WeaponBase {
  physicalMin: number;
  physicalMax: number;
  /** Seconds per attack x 1000, as in the game data (`attack_time`). */
  attackTimeMs: number;
}

export interface WeaponMods {
  /** Sum of all "% increased Physical Damage" on the weapon: prefixes, hybrid, crafted, desecrated. */
  physicalPct: number;
  /** Sum of all "Adds # to # Physical Damage". */
  flatMin: number;
  flatMax: number;
  /** Sum of all "% increased Attack Speed" of the weapon itself, not the companions' line. */
  attackSpeedPct: number;
  /** "% increased Physical Damage" of the runes the weapon is sold with. */
  runePhysicalPct: number;
  /** The weapon's quality in %. */
  quality: number;
}

/** The site assumes a buyer brings any weapon to at least this quality. */
const ASSUMED_QUALITY = 20;

export function sitePhysicalDps(base: WeaponBase, mods: WeaponMods): number {
  const average = (base.physicalMin + mods.flatMin + base.physicalMax + mods.flatMax) / 2;
  const increased = 1 + (mods.physicalPct + mods.runePhysicalPct) / 100;
  const attacksPerSecond = (1000 / base.attackTimeMs) * (1 + mods.attackSpeedPct / 100);
  return average * increased * (1 + Math.max(ASSUMED_QUALITY, mods.quality) / 100) * attacksPerSecond;
}
