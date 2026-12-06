import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { ListingPreview } from "@/types/listing";
import { PUBLIC_LISTING_COLUMNS } from "@/lib/public-listings";

export const DUPLICATE_KEY_ERROR_CODE = "23505";
export const FAVORITE_SAVE_ERROR_MESSAGE =
  "Unable to save to favorites. Please try again.";
export const FAVORITE_REMOVE_ERROR_MESSAGE =
  "Unable to remove from favorites. Please try again.";
export const FAVORITE_UNAUTHENTICATED_MESSAGE =
  "You must be logged in as a renter to save favorites.";
export const FAVORITES_LOAD_ERROR_MESSAGE =
  "We couldn't load your saved favorites. Refresh the page to try again.";

export type FavoriteActionResult = {
  ok: boolean;
  error?: string;
};

export type FavoritedListingItem =
  | { available: true; listing: ListingPreview }
  | { available: false; listingId: string };

export type FavoritedListingsResult =
  | {
      ok: true;
      items: FavoritedListingItem[];
      listings: ListingPreview[];
    }
  | { ok: false; error: string };

export interface FavoriteTransitionState {
  isFavorited: boolean;
  errorMessage: string | null;
}

/**
 * Computes the state transition after a favorite action attempt (#97).
 *
 * - On success (`result.ok === true`), sets `isFavorited` to `attemptedFavorited` and clears any error.
 * - On failure (`result.ok === false`), rolls back `isFavorited` to `previousFavorited` and returns `result.error`.
 */
export function resolveFavoriteStateAfterAction(
  previousFavorited: boolean,
  attemptedFavorited: boolean,
  result: FavoriteActionResult,
): FavoriteTransitionState {
  if (result.ok) {
    return {
      isFavorited: attemptedFavorited,
      errorMessage: null,
    };
  }

  return {
    isFavorited: previousFavorited,
    errorMessage:
      result.error ||
      (attemptedFavorited
        ? FAVORITE_SAVE_ERROR_MESSAGE
        : FAVORITE_REMOVE_ERROR_MESSAGE),
  };
}

/**
 * Inserts a favorite row for the currently authenticated renter.
 * If the row already exists (duplicate key error 23505), treats it as successfully saved (#97).
 */
export async function addFavorite(
  supabase: SupabaseClient<Database>,
  listingId: string,
): Promise<FavoriteActionResult> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: FAVORITE_UNAUTHENTICATED_MESSAGE };
  }

  const { error } = await supabase.from("favorites").insert({
    renter_id: user.id,
    listing_id: listingId,
  });

  if (error) {
    if (error.code === DUPLICATE_KEY_ERROR_CODE) {
      return { ok: true };
    }
    return { ok: false, error: FAVORITE_SAVE_ERROR_MESSAGE };
  }

  return { ok: true };
}

/**
 * Deletes a favorite row for the currently authenticated renter (#97).
 */
export async function removeFavorite(
  supabase: SupabaseClient<Database>,
  listingId: string,
): Promise<FavoriteActionResult> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: FAVORITE_UNAUTHENTICATED_MESSAGE };
  }

  const { error } = await supabase
    .from("favorites")
    .delete()
    .eq("renter_id", user.id)
    .eq("listing_id", listingId);

  if (error) {
    return { ok: false, error: FAVORITE_REMOVE_ERROR_MESSAGE };
  }

  return { ok: true };
}

/**
 * Fetches the set of listing IDs saved by the current user.
 * Called once per page on the server for /listings or listing detail views (#97).
 * Returns an empty set for unauthenticated guests, landlords, or admins.
 */
export async function getFavoritedListingIds(
  supabase: SupabaseClient<Database>,
): Promise<Set<string>> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new Set();
  }

  const { data, error } = await supabase
    .from("favorites")
    .select("listing_id")
    .eq("renter_id", user.id);

  if (error || !data) {
    return new Set();
  }

  return new Set(data.map((row) => row.listing_id));
}

export const FAVORITE_LISTING_COLUMNS =
  "id, title, monthly_rent, available_rooms, total_rooms, property_type, occupancy_type, allowed_gender, address, city, description, cover_image, images, availability_status, created_at";

/**
 * Fetches the saved listings for the currently authenticated renter (#98).
 * Joined with listings and sorted newest saved first (created_at descending).
 * Returns a failed result if the query errors out, never an empty list.
 */
export async function getFavoritedListings(
  supabase: SupabaseClient<Database>,
): Promise<FavoritedListingsResult> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: FAVORITE_UNAUTHENTICATED_MESSAGE };
  }

  const { data, error } = await supabase
    .from("favorites")
    .select(
      `
      created_at,
      listing_id,
      listing:listings!favorites_listing_id_fkey (${FAVORITE_LISTING_COLUMNS})
    `,
    )
    .eq("renter_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return { ok: false, error: FAVORITES_LOAD_ERROR_MESSAGE };
  }

  const listings: ListingPreview[] = [];
  const items: FavoritedListingItem[] = [];
  for (const row of data || []) {
    if (row.listing) {
      const preview = row.listing as unknown as ListingPreview;
      listings.push(preview);
      items.push({ available: true, listing: preview });
    } else {
      items.push({ available: false, listingId: row.listing_id });
    }
  }

  return { ok: true, items, listings };
}

/**
 * Favorites' `?notice=` when the compare page had fewer than 2 places it
 * could compare (S3-15.1, #335): a bad link, or places removed from
 * Favorites or archived since they were picked. Favorites shows
 * COMPARE_NOTE for it; nothing from the URL is shown.
 */
export const COMPARE_NOTICE = "compare-needs-two";
export const COMPARE_NOTE =
  "To compare, pick 2 to 4 places that are still in your Favorites.";
export const COMPARE_REDIRECT_PATH = `/dashboard/renter/favorites?notice=${COMPARE_NOTICE}`;

export type FavoritesToCompareResult =
  | {
      ok: true;
      /** The picked places the renter can still compare, in the order picked. */
      listings: ListingPreview[];
      /** Picked ids that aren't among them. */
      missingIds: string[];
      /**
       * The renter's own profile gender, or null if they haven't set one.
       * The best match uses it to leave out Male Only / Female Only places
       * that wouldn't take them (S3-15.2, #336).
       */
      renterGender: string | null;
    }
  | { ok: false; error: string };

/**
 * Loads the favorites the renter picked to compare (S3-15.1, #335), in the
 * order they picked them. It asks for PUBLIC_LISTING_COLUMNS, not
 * FAVORITE_LISTING_COLUMNS: the table needs the features, the house rules
 * and the map pin, which the Favorites cards don't. It also reads the
 * renter's own `profiles.gender` for the best match (S3-15.2, #336).
 *
 * Only the renter's own favorites come back (0016's policies), so a picked
 * id lands in `missingIds` when it isn't one of their favorites anymore
 * (removed in another tab), or when they can't read its listing anymore
 * (archived, the "no longer available" favorites of #278). Returns a
 * failed result if either query errors out, never an empty list: without
 * the gender, the best match could pick a place that wouldn't take them.
 */
export async function getFavoritesToCompare(
  supabase: SupabaseClient<Database>,
  ids: readonly string[],
): Promise<FavoritesToCompareResult> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: FAVORITE_UNAUTHENTICATED_MESSAGE };
  }

  // The two reads don't depend on each other, so they run at the same time.
  const [favoritesResponse, profileResponse] = await Promise.all([
    supabase
      .from("favorites")
      .select(
        `
      listing_id,
      listing:listings!favorites_listing_id_fkey (${PUBLIC_LISTING_COLUMNS})
    `,
      )
      .eq("renter_id", user.id)
      .in("listing_id", [...ids]),
    supabase.from("profiles").select("gender").eq("id", user.id).maybeSingle(),
  ]);

  if (favoritesResponse.error || profileResponse.error) {
    return { ok: false, error: FAVORITES_LOAD_ERROR_MESSAGE };
  }

  const listingsById = new Map<string, ListingPreview>();
  for (const row of favoritesResponse.data || []) {
    if (row.listing) {
      listingsById.set(
        row.listing_id,
        row.listing as unknown as ListingPreview,
      );
    }
  }

  const listings: ListingPreview[] = [];
  const missingIds: string[] = [];
  for (const id of ids) {
    const listing = listingsById.get(id);
    if (listing) {
      listings.push(listing);
    } else {
      missingIds.push(id);
    }
  }

  return {
    ok: true,
    listings,
    missingIds,
    renterGender: profileResponse.data?.gender ?? null,
  };
}
