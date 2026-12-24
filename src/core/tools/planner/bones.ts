import type { MaterialKey } from "../../craftMaterials";

/** The bone that desecrates each planner class (the UI shows its art on desecrated-pool mods). */
export const BONE: Readonly<Record<string, MaterialKey>> = { Rings: "preservedCollarbone", Amulets: "preservedCollarbone", Belts: "preservedCollarbone", Jewels: "preservedCranium" };
/** Ancient bones (modifier level 40+); jewels have none (no Ancient Cranium). */
export const ANCIENT_BONE: Readonly<Record<string, MaterialKey>> = { Rings: "ancientCollarbone", Amulets: "ancientCollarbone", Belts: "ancientCollarbone" };
