import { defineTarget, type TargetSpec } from "../engine/target";
import type { WeaponBase } from "../pricing/weaponDps";
import { PHYSICAL_PREFIXES } from "./physicalPrefixes";

/** The physical two-hand sword, used to score the training cases. Not planned for players yet. */

export const SWORD_BASES: Readonly<Record<string, WeaponBase>> = {
  Greatsword: { physicalMin: 81, physicalMax: 190, attackTimeMs: 1000 },
  Khanda: { physicalMin: 72, physicalMax: 133, attackTimeMs: 833 },
};

export function physicalTwoHandSword(base = "Greatsword"): TargetSpec {
  const keys = ["pp1", "pp2", "pp3", "pp4"];
  const useful = [{ anyOf: keys }, { anyOf: ["fp"] }, { anyOf: ["as"] }];
  return defineTarget({
    id: "sword-physical",
    label: "Physical two-hand sword",
    itemClass: "Two Hand Swords",
    base,
    ilvl: 82,
    whittleSplit: 1,
    classes: [...PHYSICAL_PREFIXES, { id: "as", label: "Attack Speed, 17%+", role: "accepted", side: "suffix", families: ["LocalIncreasedAttackSpeed"], minLevel: 45 }],
    results: [
      { id: "full", label: "finished sword: % physical, flat, hybrid and attack speed", grade: 3, rarity: "R", full: true, needs: [...useful, { anyOf: ["hy"] }] },
      { id: "useful", label: "% physical, flat physical and attack speed", grade: 2, rarity: "R", acceptable: true, needs: useful },
      { id: "damage", label: "% physical and flat physical", grade: 1, rarity: "R", needs: useful.slice(0, 2) },
    ],
    evidence: ["Same physical DPS mods as the bow. + skill levels are wanted by every case but not priced."],
  });
}
