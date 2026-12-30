import type { Item, RealMod } from "../../core/craft/engine/simulator/item";
import { simulateWeapon, type WeaponSimulation } from "./simulateWeapon";

/**
 * How the engine's finished bows were made, in the words a trade listing uses: which mod is
 * fractured, marked, crafted or from a bone. For comparing with real listings, never for tuning.
 */

const BANDS = [[500, 600], [600, 700], [700, Infinity]] as const;

const isSpeed = (m: RealMod): boolean => m.groups.includes("IncreasedAttackSpeed") || /AttackSpeed/.test(m.modId);

function nameOf(m: RealMod): string {
  if (isSpeed(m)) return "attack speed";
  if (m.groups.includes("LocalPhysicalDamagePercent")) return "phys%";
  if (m.groups.includes("LocalIncreasedPhysicalDamagePercentAndAccuracyRating")) return "hybrid";
  if (m.groups.includes("PhysicalDamage")) return "flat";
  if (m.modId === "EssenceAttackSkillLevel1H1") return "+attack levels";
  if (m.groups.includes("IncreaseSocketedGemLevel")) return "+projectile levels";
  return "other";
}

function traitsOf(item: Item): Set<string> {
  const mods = item.slots.flatMap((s) => (s.kind === "mod" ? [s] : []));
  const out = new Set<string>();
  for (const m of mods) {
    const name = nameOf(m);
    if (name !== "other") out.add(`has ${name}`);
    if (m.crafted) out.add(`crafted: ${name}`);
    if (m.desecrated) out.add(`bone: ${name}`);
    if (m.lockedBy === "orb") out.add("ANY fractured by the orb").add(`orb-fractured: ${name}`);
    if (m.lockedBy === "mark") out.add("ANY mark").add(`marked: ${name}`);
  }
  if (mods.filter((m) => m.crafted).length > 1) out.add("two crafted mods");
  return out;
}

export function bowTraces(input: Omit<WeaponSimulation, "onSale">): string {
  const counts = BANDS.map(() => ({ n: 0, traits: new Map<string, number>() }));
  const onSale = (item: Item, pdps: number): void => {
    const band = counts[BANDS.findIndex(([from, to]) => pdps >= from && pdps < to)];
    if (!band) return;
    band.n++;
    for (const t of traitsOf(item)) band.traits.set(t, (band.traits.get(t) ?? 0) + 1);
  };
  const { runs } = simulateWeapon({ ...input, onSale });
  const lines = counts.map(({ n, traits }, i) => {
    const shares = [...traits].sort((a, b) => b[1] - a[1]).filter(([, x]) => x / n >= 0.05).map(([t, x]) => `${Math.round((100 * x) / n)}% ${t}`);
    return `  ${BANDS[i]![0]}+ physical DPS: ${n} of ${runs} sales${n > 0 ? `; ${shares.join(", ")}` : ""}`;
  });
  return [`How the bows sold from ${input.route.start.label} were made:`, ...lines].join("\n");
}
