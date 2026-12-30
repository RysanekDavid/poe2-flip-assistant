import { baseSpec, finishedWeaponSpec, WEAPON_STATS, type PriceSpec, type SideMod } from "../../core/craft/pricing/specs";

/** The searches of the physical-bow measurement, by name, so a run can ask for some of them. */
export interface PlannedSearch {
  id: string;
  spec: PriceSpec;
}

/**
 * Warmonger and Obliterator are the bases strong bows are made on. Guardian is rare among them,
 * but crafters buy it as the cheaper base with nearly the same damage.
 */
const BASES = { warmonger: "Warmonger Bow", obliterator: "Obliterator Bow", guardian: "Guardian Bow" } as const;
const LOW_ILVL = 81;
/** 170%+ physical needs item level 82. A search from 81 returns only cheaper bows that can never roll it, so both are asked. */
const WHITE_ILVL = 82;
const PHYSICAL_BANDS = [120, 140, 155, 170] as const;
const PDPS_STEPS = [350, 400, 450, 500, 550, 600, 650, 700] as const;

const bow = (pdpsMin: number, sideMods: readonly SideMod[] = []): PriceSpec => finishedWeaponSpec({ category: "weapon.bow", pdpsMin, sideMods });

const bases: PlannedSearch[] = Object.entries(BASES).flatMap(([key, baseType]) => [
  ...PHYSICAL_BANDS.map((min) => ({
    id: `${key}-magic-${min}`,
    spec: baseSpec({ baseType, rarity: "magic", ilvlMin: LOW_ILVL, stats: [{ id: WEAPON_STATS.physicalPct, min }] }),
  })),
  { id: `${key}-white`, spec: baseSpec({ baseType, rarity: "normal", ilvlMin: LOW_ILVL }) },
  { id: `${key}-white-${WHITE_ILVL}`, spec: baseSpec({ baseType, rarity: "normal", ilvlMin: WHITE_ILVL }) },
]);

/** Asked on top of a DPS step, so the difference to the plain step is what buyers pay for the mod. */
const SIDE_MODS = {
  "attack-speed": { ids: WEAPON_STATS.attackSpeed, min: 15 },
  "attack-levels": { ids: WEAPON_STATS.attackLevels, min: 2 },
  "projectile-levels": { ids: WEAPON_STATS.projectileLevels, min: 3 },
  "crit-damage": { ids: WEAPON_STATS.critDamage, min: 20 },
} as const;

const steps: PlannedSearch[] = PDPS_STEPS.flatMap((min) => [
  { id: `rare-${min}`, spec: bow(min) },
  ...Object.entries(SIDE_MODS).map(([name, mod]) => ({ id: `rare-${min}-${name}`, spec: bow(min, [mod]) })),
]);

export const BOW_PLAN: readonly PlannedSearch[] = [...bases, ...steps];
