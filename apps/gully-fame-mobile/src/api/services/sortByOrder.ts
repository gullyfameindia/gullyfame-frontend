/**
 * Admin-chosen order for library lists: items with a `sortOrder` come first (lowest first),
 * the rest keep the server's order (newest first). Stable, so equal orders keep server order.
 */
export function sortByOrder<T extends { sortOrder?: unknown }>(list: T[]): T[] {
  const key = (x: T) =>
    typeof x.sortOrder === "number" && Number.isFinite(x.sortOrder)
      ? x.sortOrder
      : Number.POSITIVE_INFINITY;
  return list
    .map((item, i) => ({ item, i }))
    .sort((a, b) => key(a.item) - key(b.item) || a.i - b.i)
    .map((x) => x.item);
}
