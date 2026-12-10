export interface PublicHomeStatsRow {
  available_rooms: number | null;
  city: string | null;
}

export interface PublicHomeStats {
  openListingsCount: number;
  availableRoomsCount: number;
  cities: string[];
  loadFailed: boolean;
}

/**
 * Summarizes guest-readable published browsable listings for the home page metrics.
 */
export function summarizePublicHomeStats(
  rows: readonly PublicHomeStatsRow[] | null | undefined,
  loadFailed: boolean,
): PublicHomeStats {
  if (loadFailed || !rows) {
    return {
      openListingsCount: 0,
      availableRoomsCount: 0,
      cities: [],
      loadFailed: true,
    };
  }

  let availableRoomsCount = 0;
  const citySet = new Set<string>();

  for (const row of rows) {
    availableRoomsCount += Math.max(0, row.available_rooms ?? 0);
    const trimmedCity = row.city?.trim();
    if (trimmedCity) {
      citySet.add(trimmedCity);
    }
  }

  return {
    openListingsCount: rows.length,
    availableRoomsCount,
    cities: [...citySet].sort((a, b) => a.localeCompare(b)),
    loadFailed: false,
  };
}
