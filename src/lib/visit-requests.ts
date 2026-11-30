import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { LandlordVisitRequest } from "@/types/visit-request";
import type { VisitStatus } from "@/lib/visit-status";

export type LoadLandlordVisitRequestsResult =
  { ok: true; requests: LandlordVisitRequest[] } | { ok: false; requests: [] };

const RENTER_FK = "profiles!visit_requests_renter_id_fkey";
const LISTING_FK = "listings!visit_requests_listing_id_fkey";

/**
 * Loads all visit requests for `landlordId` (#110), ordered by scheduled date
 * and start time. Returns `ok: false` on query failure so the UI can show an
 * error banner instead of an empty state.
 */
export async function loadLandlordVisitRequests(
  supabase: SupabaseClient<Database>,
  landlordId: string,
): Promise<LoadLandlordVisitRequestsResult> {
  const { data, error } = await supabase
    .from("visit_requests")
    .select(
      `
        id,
        listing_id,
        renter_id,
        visit_date,
        start_time,
        end_time,
        attendees,
        message,
        status,
        decline_reason,
        created_at,
        listing:${LISTING_FK}(id, title, address, monthly_rent),
        renter:${RENTER_FK}(id, full_name, email, contact_number, occupation_status)
      `,
    )
    .eq("landlord_id", landlordId)
    .order("visit_date", { ascending: true })
    .order("start_time", { ascending: true });

  if (error) {
    console.error("Load landlord visit requests error:", error);
    return { ok: false, requests: [] };
  }

  return {
    ok: true,
    requests: (data ?? []).map((row) => ({
      id: row.id,
      listingId: row.listing_id,
      listingTitle: row.listing?.title?.trim() || "Listing",
      listingAddress: row.listing?.address?.trim() || "",
      monthlyRent: row.listing?.monthly_rent ?? 0,
      renterId: row.renter_id,
      renterName: row.renter?.full_name?.trim() || "Renter",
      renterEmail: row.renter?.email?.trim() || null,
      renterPhone: row.renter?.contact_number?.trim() || null,
      renterOccupation: row.renter?.occupation_status?.trim() || null,
      visitDate: row.visit_date,
      startTime: row.start_time,
      endTime: row.end_time,
      attendees: row.attendees,
      message: row.message ?? null,
      status: row.status as VisitStatus,
      declineReason: row.decline_reason ?? null,
      createdAt: row.created_at,
    })),
  };
}
