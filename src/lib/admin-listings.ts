import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import {
  listingStatusView,
  type ListingStatus,
} from "@/lib/listing-status-view";

/**
 * The admin's Listing Management page (#310): every published listing,
 * with its landlord. It showed made-up listings before, with a Reports
 * column and Suspend / Remove buttons that only changed the screen (#294).
 *
 * READ ONLY. Hiding or removing someone else's listing would need new
 * admin policies first, so the page has no actions; each row links to the
 * listing's own page.
 *
 * PUBLISHED ONLY. An admin reads listings like any signed-in user (0025):
 * published ones, plus their own drafts and archived ones (an admin has
 * none). The filter on visibility says so plainly, as every page that
 * lists listings must (AGENTS.md). No service key.
 */

/** The foreign key that names the landlord in a PostgREST join. */
const LANDLORD = "profiles!listings_landlord_id_fkey";

/** One row of the page's table. */
export interface AdminListing {
  id: string;
  title: string;
  address: string;
  city: string | null;
  propertyType: string | null;
  totalRooms: number | null;
  availableRooms: number;
  monthlyRent: number;
  /** One of the three statuses; anything else reads as Available. */
  availabilityStatus: ListingStatus;
  /** The landlord's name, or null if their profile has none. */
  landlordName: string | null;
  createdAt: string;
}

export type AdminListingsResult =
  | { ok: true; listings: AdminListing[] }
  /** The read failed: the page says so rather than showing an empty list. */
  | { ok: false };

/** A listings row as loadAdminListings reads it, with its landlord's name. */
export type AdminListingRow = Pick<
  Database["public"]["Tables"]["listings"]["Row"],
  | "id"
  | "title"
  | "address"
  | "city"
  | "property_type"
  | "total_rooms"
  | "available_rooms"
  | "monthly_rent"
  | "availability_status"
  | "created_at"
> & { landlord: { full_name: string | null } | null };

/** One row as the page shows it (unit-tested in admin-listings.test.ts). */
export function toAdminListing(row: AdminListingRow): AdminListing {
  return {
    id: row.id,
    title: row.title,
    address: row.address,
    city: row.city?.trim() || null,
    propertyType: row.property_type?.trim() || null,
    totalRooms: row.total_rooms,
    availableRooms: row.available_rooms,
    monthlyRent: row.monthly_rent,
    availabilityStatus: listingStatusView(row.availability_status).status,
    landlordName: row.landlord?.full_name?.trim() || null,
    createdAt: row.created_at,
  };
}

/**
 * Loads every published listing, newest first, with its landlord's name.
 * Returns ok: false if the read fails.
 */
export async function loadAdminListings(
  supabase: SupabaseClient<Database>,
): Promise<AdminListingsResult> {
  const { data, error } = await supabase
    .from("listings")
    .select(
      `id, title, address, city, property_type, total_rooms, available_rooms, monthly_rent, availability_status, created_at, landlord:${LANDLORD}(full_name)`,
    )
    .eq("visibility", "published")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Admin listings read error:", error);
    return { ok: false };
  }

  return { ok: true, listings: data.map(toAdminListing) };
}

// ── The search box and the status filter ────────────────────────────

export type ListingStatusFilter = "all" | ListingStatus;

/**
 * The listings matching the search box (in the title, address, city or
 * landlord's name, any case) and the status filter, in the same order.
 */
export function filterAdminListings(
  listings: AdminListing[],
  query: string,
  status: ListingStatusFilter,
): AdminListing[] {
  const q = query.trim().toLowerCase();
  return listings.filter((listing) => {
    if (status !== "all" && listing.availabilityStatus !== status) {
      return false;
    }
    if (!q) return true;
    return [
      listing.title,
      listing.address,
      listing.city,
      listing.landlordName,
    ].some((text) => (text ?? "").toLowerCase().includes(q));
  });
}

// ── What a row says ─────────────────────────────────────────────────

/** "3 of 8 rooms free", or "3 rooms free" when the total isn't set. */
export function roomsLabel(
  availableRooms: number,
  totalRooms: number | null,
): string {
  const rooms = (count: number) => (count === 1 ? "room" : "rooms");
  return totalRooms === null
    ? `${availableRooms} ${rooms(availableRooms)} free`
    : `${availableRooms} of ${totalRooms} ${rooms(totalRooms)} free`;
}

/** "₱4,500", the way the rest of the app writes a rent. */
export function formatRent(amount: number): string {
  return `₱${amount.toLocaleString("en-US")}`;
}
