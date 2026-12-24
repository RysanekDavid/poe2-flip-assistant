import { BowArrow, Circle, Crosshair, Diamond, Feather, Footprints, Gem, Hand, HardHat, Minus, Shield, Shirt, Slash, Swords, Wand, type LucideIcon } from "lucide-react";
import { BASE_ART } from "./baseArtMap";

/**
 * Art for an item window: the self-hosted base icon, else whatever live art the caller holds (a
 * comparable listing's icon), else a glyph of the item class — never a broken image.
 */

const CLASS_GLYPH: Readonly<Record<string, LucideIcon>> = {
  Bows: BowArrow,
  Crossbows: Crosshair,
  Wands: Wand,
  Staves: Wand,
  Quarterstaves: Slash,
  Spears: Swords,
  Quivers: Feather,
  Helmets: HardHat,
  "Body Armours": Shirt,
  Gloves: Hand,
  Boots: Footprints,
  "Tower Shields": Shield,
  Rings: Circle,
  Amulets: Gem,
  Belts: Minus,
  Jewels: Diamond,
};

export function ClassGlyph({ itemClass, className }: { itemClass: string; className: string }) {
  const Glyph = CLASS_GLYPH[itemClass] ?? Gem;
  return <Glyph aria-hidden className={`text-neutral-400 ${className}`} />;
}

export const itemArtSrc = (baseName: string, liveIcon?: string | null): string | null => BASE_ART[baseName] ?? liveIcon ?? null;
