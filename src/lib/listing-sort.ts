export type ListingSortKey =
  "default" | "rent-asc" | "rent-desc" | "rooms-desc";

export const LISTING_SORT_KEYS: readonly ListingSortKey[] = [
  "default",
  "rent-asc",
  "rent-desc",
  "rooms-desc",
];

export function isListingSortKey(value: string): value is ListingSortKey {
  return (LISTING_SORT_KEYS as readonly string[]).includes(value);
}

interface SortableListing {
  monthly_rent: number;
  available_rooms: number;
  created_at?: string | null;
}

function createdAtMs(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Sorts browse listings without mutating the source array.
 * `"default"` preserves the incoming order (nearest-first when a radius point
 * is active, otherwise newest-first from the server query).
 */
export function sortListings<T extends SortableListing>(
  items: readonly T[],
  sortKey: ListingSortKey,
): T[] {
  if (sortKey === "default") {
    return [...items];
  }

  return [...items].sort((a, b) => {
    if (sortKey === "rent-asc") {
      return (
        a.monthly_rent - b.monthly_rent ||
        createdAtMs(b.created_at) - createdAtMs(a.created_at)
      );
    }

    if (sortKey === "rent-desc") {
      return (
        b.monthly_rent - a.monthly_rent ||
        createdAtMs(b.created_at) - createdAtMs(a.created_at)
      );
    }

    // "rooms-desc"
    return (
      b.available_rooms - a.available_rooms || a.monthly_rent - b.monthly_rent
    );
  });
}
