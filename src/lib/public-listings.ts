import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { ListingStatus } from "@/lib/listing-status-view";

/**
 * The listings renters and guests browse. /listings and the renter's Find
 * a Place both load them from here, so the two pages can't drift apart
 * again: each had its own copy of this query, and both lost the
 * almost-full listings at once (#300, #309).
 */

/**
 * The columns the browse pages need (ListingPreview in
 * src/types/listing.ts): the cards, the filters and the map's pins.
 * Contact details are left out: they're for signed-in users, on a
 * listing's own page (#19).
 *
 * The database holds guests to this list too: anon can select only these
 * columns (migrations 0024 and 0025, #338, #275), so a guest's query for
 * any other column, or for `*`, fails with 42501. A column added here needs
 * a migration that grants it to anon (see AGENTS.md); rls-listings.db.test.ts
 * fails without it.
 */
export const PUBLIC_LISTING_COLUMNS =
  "id, title, monthly_rent, available_rooms, total_rooms, property_type, occupancy_type, allowed_gender, address, city, description, cover_image, images, availability_status, amenities, utilities, room_features, bathroom_features, kitchen_features, laundry_features, safety_features, house_rules, latitude, longitude, created_at, visibility";

/**
 * The statuses a renter can still ask about: available and almost full.
 * Fully occupied listings stay off the browse pages.
 */
export const BROWSABLE_LISTING_STATUSES = [
  "available",
  "almost_full",
] as const satisfies readonly ListingStatus[];

/**
 * The listings to browse, newest first. Filters by visibility = "published"
 * explicitly so signed-in landlords (who can read their own drafts and archived
 * listings via RLS) never see their unpublished listings on /listings (#275).
 */
export function loadBrowsableListings(supabase: SupabaseClient<Database>) {
  return supabase
    .from("listings")
    .select(PUBLIC_LISTING_COLUMNS)
    .eq("visibility", "published")
    .in("availability_status", [...BROWSABLE_LISTING_STATUSES])
    .order("created_at", { ascending: false });
}

/**
 * One listing, as a guest sees it on /listings/<id> (#333) and in the
 * link preview Messenger and Facebook show for it: the public columns
 * only, never `*`, so the landlord's contact info stays off the page (the
 * database refuses it to guests anyway, #338).
 *
 * Published only, like the browse pages: a landlord's draft or archived
 * listing has no public page. Fully occupied listings still open, with
 * their badge. Use `.maybeSingle()`'s result with `lookupListing`
 * (src/lib/listing-lookup.ts): "no row" is a missing listing.
 */
export function loadPublicListing(
  supabase: SupabaseClient<Database>,
  id: string,
) {
  return supabase
    .from("listings")
    .select(PUBLIC_LISTING_COLUMNS)
    .eq("id", id)
    .eq("visibility", "published")
    .maybeSingle();
}
