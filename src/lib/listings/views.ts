import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const UNIQUE_VIOLATION_CODE = "23505";

export interface LandlordListingStats {
  /** Unique renter view counts keyed by listing ID, or null if the read failed. */
  viewsByListing: Record<string, number> | null;
  /** Conversation inquiry counts keyed by listing ID, or null if the read failed. */
  inquiriesByListing: Record<string, number> | null;
}

/**
 * Tallies rows by `listing_id`. Pure helper so counts can be unit-tested
 * without a database.
 */
export function countByListingId(
  rows: readonly { listing_id: string }[],
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of rows) {
    counts[row.listing_id] = (counts[row.listing_id] ?? 0) + 1;
  }
  return counts;
}

/**
 * Records a unique view when a signed-in renter opens a listing's detail page
 * (S3-12.2, #281).
 *
 * Does NOT chain `.select()`: renters can insert into `listing_views` but
 * cannot read from it (the SELECT policy is landlord-only, 0026). Calling
 * `.select()` after insert makes Postgres check the new row against the
 * landlord-only SELECT policy and refuse with 42501.
 *
 * Unique constraint violations (`23505`) are ignored silently because each
 * renter is counted at most once per listing. Other errors are logged and
 * swallowed so a transient failure never breaks or delays the page render.
 */
export async function recordListingView(
  supabase: SupabaseClient<Database>,
  listingId: string,
  viewerId: string,
): Promise<void> {
  try {
    const { error } = await supabase.from("listing_views").insert({
      listing_id: listingId,
      viewer_id: viewerId,
    });

    if (error && error.code !== UNIQUE_VIOLATION_CODE) {
      console.error("Failed to record listing view:", error);
    }
  } catch (err) {
    console.error("Unexpected error recording listing view:", err);
  }
}

/**
 * Loads live unique renter view counts (`listing_views`) and inquiry counts
 * (`conversations`) for a landlord's listings (S3-12.3, #282).
 *
 * Both queries rely on RLS (landlords can only read views and conversations
 * for their own listings). Transient failures are logged and return `null`
 * for that metric so the UI shows an error / "–" rather than a misleading 0.
 */
export async function loadLandlordListingStats(
  supabase: SupabaseClient<Database>,
  listingIds: readonly string[],
): Promise<LandlordListingStats> {
  if (listingIds.length === 0) {
    return { viewsByListing: {}, inquiriesByListing: {} };
  }

  const ids = [...listingIds];

  const [viewsResult, conversationsResult] = await Promise.all([
    supabase.from("listing_views").select("listing_id").in("listing_id", ids),
    supabase.from("conversations").select("listing_id").in("listing_id", ids),
  ]);

  if (viewsResult.error) {
    console.error("Failed to load listing views:", viewsResult.error);
  }
  if (conversationsResult.error) {
    console.error(
      "Failed to load listing inquiries:",
      conversationsResult.error,
    );
  }

  return {
    viewsByListing: viewsResult.error
      ? null
      : countByListingId(viewsResult.data ?? []),
    inquiriesByListing: conversationsResult.error
      ? null
      : countByListingId(conversationsResult.data ?? []),
  };
}
