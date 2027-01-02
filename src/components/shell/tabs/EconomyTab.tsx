"use client";

import dynamic from "next/dynamic";
import { PanelLoading } from "../PanelLoading";

const PricesTool = dynamic(() => import("../../market/prices/PricesTool").then((m) => m.PricesTool), {
  loading: PanelLoading,
});

/** What the market is doing and what every item costs, one click from anywhere. */
export function EconomyTab() {
  return <PricesTool />;
}
