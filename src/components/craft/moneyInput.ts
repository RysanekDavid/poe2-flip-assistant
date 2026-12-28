const THOUSANDS = /^\d{1,3}(,\d{3})+(\.\d+)?$/;

/**
 * "1,5" and "1.5" are one and a half, "1,200" and "1 200" are twelve hundred: the app prints
 * thousands with a comma, and nobody types a price to three decimals. Not a positive number → null.
 */
export function parseAmount(text: string): number | null {
  const compact = text.replace(/\s/g, "");
  if (compact === "") return null;
  const n = Number(THOUSANDS.test(compact) ? compact.replaceAll(",", "") : compact.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}
