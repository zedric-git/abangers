import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ACTIVE_BOOKING_STATUSES,
  type BookingStatus,
} from "@/lib/validations/booking";
import type { Database } from "@/types/database";

type BookingRow = Database["public"]["Tables"]["bookings"]["Row"];
type VisitRequestRow = Database["public"]["Tables"]["visit_requests"]["Row"];

export interface RenterProfileSummary {
  id: string;
  fullName: string;
  email: string | null;
  contactNumber: string | null;
}

export interface RenterListingSummary {
  id: string;
  title: string;
  monthlyRent: number;
}

export interface LandlordTenantRecord {
  id: BookingRow["id"];
  listingId: BookingRow["listing_id"];
  renterId: BookingRow["renter_id"];
  status: Extract<BookingStatus, "reserved" | "active">;
  bookedAt: BookingRow["created_at"];
  renter: RenterProfileSummary;
  listing: RenterListingSummary;
}

export interface InterestedRenterRecord {
  id: VisitRequestRow["id"];
  listingId: VisitRequestRow["listing_id"];
  renterId: VisitRequestRow["renter_id"];
  status: "pending" | "confirmed";
  visitDate: VisitRequestRow["visit_date"];
  startTime: VisitRequestRow["start_time"];
  endTime: VisitRequestRow["end_time"];
  attendees: VisitRequestRow["attendees"];
  message: VisitRequestRow["message"];
  createdAt: VisitRequestRow["created_at"];
  renter: RenterProfileSummary;
  listing: RenterListingSummary;
}

export interface LoadLandlordRentersResult {
  ok: boolean;
  reservedRenters: LandlordTenantRecord[];
  tenants: LandlordTenantRecord[];
  interestedRenters: InterestedRenterRecord[];
  error?: { code?: string; message?: string } | null;
}

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

function normalizeProfile(
  profile:
    | Pick<ProfileRow, "id" | "full_name" | "email" | "contact_number">
    | null
    | undefined,
  fallbackId: string,
): RenterProfileSummary {
  const fullName = profile?.full_name?.trim() || "Renter";
  return {
    id: profile?.id ?? fallbackId,
    fullName,
    email: profile?.email ?? null,
    contactNumber: profile?.contact_number ?? null,
  };
}

/**
 * Loads reserved bookings (`reservedRenters`), active bookings (`tenants`),
 * and pending/confirmed visit requests (`interestedRenters`) for listings
 * owned by `landlordId` (#284, #363).
 *
 * Uses `listings!inner(...)` so PostgREST drops rows whose listing doesn't
 * match `landlord_id`, and is shared directly with `#285`'s RLS DB tests.
 */
export async function loadLandlordRenters(
  supabase: SupabaseClient<Database>,
  landlordId: string,
): Promise<LoadLandlordRentersResult> {
  const [bookingsRes, visitsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        `
          id,
          listing_id,
          renter_id,
          status,
          created_at,
          profiles!bookings_renter_id_fkey (
            id,
            full_name,
            email,
            contact_number
          ),
          listings!inner (
            id,
            title,
            monthly_rent,
            landlord_id
          )
        `,
      )
      .in("status", [...ACTIVE_BOOKING_STATUSES])
      .eq("listings.landlord_id", landlordId)
      .order("created_at", { ascending: false }),
    supabase
      .from("visit_requests")
      .select(
        `
          id,
          listing_id,
          renter_id,
          status,
          visit_date,
          start_time,
          end_time,
          attendees,
          message,
          created_at,
          profiles!visit_requests_renter_id_fkey (
            id,
            full_name,
            email,
            contact_number
          ),
          listings!inner (
            id,
            title,
            monthly_rent,
            landlord_id
          )
        `,
      )
      .in("status", ["pending", "confirmed"])
      .eq("listings.landlord_id", landlordId)
      .order("visit_date", { ascending: true })
      .order("start_time", { ascending: true }),
  ]);

  if (bookingsRes.error || visitsRes.error) {
    const firstError = bookingsRes.error ?? visitsRes.error;
    console.error("Failed to load landlord renters:", firstError);
    return {
      ok: false,
      reservedRenters: [],
      tenants: [],
      interestedRenters: [],
      error: firstError,
    };
  }

  const allBookings: LandlordTenantRecord[] = (bookingsRes.data ?? []).map(
    (row) => ({
      id: row.id,
      listingId: row.listing_id,
      renterId: row.renter_id,
      status: row.status === "active" ? "active" : "reserved",
      bookedAt: row.created_at,
      renter: normalizeProfile(row.profiles, row.renter_id),
      listing: {
        id: row.listings.id,
        title: row.listings.title,
        monthlyRent: row.listings.monthly_rent,
      },
    }),
  );

  const reservedRenters = allBookings.filter((b) => b.status === "reserved");
  const tenants = allBookings.filter((b) => b.status === "active");

  const interestedRenters: InterestedRenterRecord[] = (
    visitsRes.data ?? []
  ).map((row) => ({
    id: row.id,
    listingId: row.listing_id,
    renterId: row.renter_id,
    status: row.status === "confirmed" ? "confirmed" : "pending",
    visitDate: row.visit_date,
    startTime: row.start_time,
    endTime: row.end_time,
    attendees: row.attendees,
    message: row.message,
    createdAt: row.created_at,
    renter: normalizeProfile(row.profiles, row.renter_id),
    listing: {
      id: row.listings.id,
      title: row.listings.title,
      monthlyRent: row.listings.monthly_rent,
    },
  }));

  return {
    ok: true,
    reservedRenters,
    tenants,
    interestedRenters,
  };
}
