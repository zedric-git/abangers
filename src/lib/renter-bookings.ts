import type { SupabaseClient } from "@supabase/supabase-js";
import {
  groupBillsByBookingId,
  normalizeBookingBillRow,
  type BillRecord,
} from "@/lib/bills";
import {
  bookingStatusSchema,
  type BookingStatus,
} from "@/lib/validations/booking";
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
  status: BookingStatus;
  statusLabel: string;
  bookedAt: string;
  listing: RenterBookingListing | null;
  bills: BillRecord[];
}

export type LoadRenterBookingsResult =
  { ok: true; bookings: RenterBookingItem[] } | { ok: false; bookings: [] };

const STATUS_LABELS: Record<BookingStatus, string> = {
  reserved: "Reserved",
  active: "You live here",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Maps a booking's database status to the renter-facing label (#358). */
export function bookingStatusLabel(status: BookingStatus): string {
  return STATUS_LABELS[status];
}

export const RENTER_BOOKING_TABS = [
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
] as const;

export type RenterBookingTab = (typeof RENTER_BOOKING_TABS)[number]["id"];

/** Returns whether a booking belongs to the given My Bookings tab (#359). */
export function matchesRenterBookingTab(
  status: BookingStatus,
  tab: RenterBookingTab,
): boolean {
  if (tab === "active") {
    return status === "reserved" || status === "active";
  }
  return status === tab;
}

/** Filters bookings for the selected My Bookings tab (#359). */
export function filterRenterBookingsByTab(
  bookings: readonly RenterBookingItem[],
  tab: RenterBookingTab,
): RenterBookingItem[] {
  return bookings.filter((b) => matchesRenterBookingTab(b.status, tab));
}

/**
 * Loads all bookings and their bills for `renterId` (#358, #385), newest first.
 *
 * Embeds `listings` without `!inner` so a booking whose listing is archived
 * or turned back into a draft (0025 RLS) stays in the list with `listing: null`
 * and shows as "No longer listed".
 */
export async function loadRenterBookings(
  supabase: SupabaseClient<Database>,
  renterId: string,
): Promise<LoadRenterBookingsResult> {
  const [bookingsRes, billsRes] = await Promise.all([
    supabase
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
      .order("created_at", { ascending: false }),
    supabase
      .from("booking_bills")
      .select(
        `
          id,
          booking_id,
          category,
          label,
          amount,
          due_date,
          note,
          status,
          paid_at,
          payment_method,
          payment_reference,
          created_at,
          updated_at
        `,
      )
      .eq("renter_id", renterId)
      .order("due_date", { ascending: false }),
  ]);

  if (bookingsRes.error || billsRes.error) {
    console.error(
      "Failed to load renter bookings:",
      bookingsRes.error ?? billsRes.error,
    );
    return { ok: false, bookings: [] };
  }

  const billsByBookingId = groupBillsByBookingId(
    (billsRes.data ?? []).map(normalizeBookingBillRow),
  );

  const bookings: RenterBookingItem[] = (bookingsRes.data ?? []).map((row) => {
    const parsedStatus = bookingStatusSchema.safeParse(row.status);
    const status: BookingStatus = parsedStatus.success
      ? parsedStatus.data
      : "reserved";

    return {
      id: row.id,
      listingId: row.listing_id,
      status,
      statusLabel: bookingStatusLabel(status),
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
      bills: billsByBookingId.get(row.id) ?? [],
    };
  });

  return { ok: true, bookings };
}
