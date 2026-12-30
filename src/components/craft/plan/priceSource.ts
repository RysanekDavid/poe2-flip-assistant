import type { DocPrice } from "../../../core/craft/engine/planDocument";

/** Where a price comes from, in one or two words. An ask is not proof that anyone paid it. */
export function priceSource(price: Pick<DocPrice, "status" | "kind">): string {
  if (price.status === "assumed") return "a guess";
  if (price.status === "unknown") return "no price";
  return price.kind === "trade" ? "from trades" : "asking price";
}
