import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export interface RenterBookingListing {
  id: string;
  title: string;
  address: string;
  city: string | null;
  monthlyRent: number;
  coverPhoto: string | null;
}

export interface RenterBookingItem {
  id: string;
  listingId: string;
  status: string;
  statusLabel: string;
  bookedAt: string;
  listing: RenterBookingListing | null;
}

export type LoadRenterBookingsResult =
  { ok: true; bookings: RenterBookingItem[] } | { ok: false; bookings: [] };

const STATUS_LABELS: Record<string, string> = {
  confirmed: "Reserved",
  reserved: "Reserved",
  active: "You live here",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Maps a booking's database status to the renter-facing label (#358). */
export function bookingStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? "Reserved";
}

/**
 * Loads all bookings for `renterId` (#358), newest first.
 *
 * Embeds `listings` without `!inner` so a booking whose listing is archived
 * or turned back into a draft (0025 RLS) stays in the list with `listing: null`
 * and shows as "No longer listed".
 */
export async function loadRenterBookings(
  supabase: SupabaseClient<Database>,
  renterId: string,
): Promise<LoadRenterBookingsResult> {
  const { data, error } = await supabase
    .from("bookings")
    .select(
      `
        id,
        listing_id,
        status,
        created_at,
        listings (
          id,
          title,
          address,
          city,
          monthly_rent,
          cover_image,
          images
        )
      `,
    )
    .eq("renter_id", renterId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Failed to load renter bookings:", error);
    return { ok: false, bookings: [] };
  }

  const bookings: RenterBookingItem[] = (data ?? []).map((row) => ({
    id: row.id,
    listingId: row.listing_id,
    status: row.status,
    statusLabel: bookingStatusLabel(row.status),
    bookedAt: row.created_at,
    listing: row.listings
      ? {
          id: row.listings.id,
          title: row.listings.title?.trim() || "Listing",
          address: row.listings.address?.trim() || "",
          city: row.listings.city?.trim() || null,
          monthlyRent: row.listings.monthly_rent,
          coverPhoto:
            row.listings.cover_image || row.listings.images?.[0] || null,
        }
      : null,
  }));

  return { ok: true, bookings };
}
