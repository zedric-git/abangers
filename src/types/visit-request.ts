import type { Database } from "@/types/database";
import type { VisitStatus } from "@/lib/visit-status";

type VisitRequestRow = Database["public"]["Tables"]["visit_requests"]["Row"];
type ListingRow = Database["public"]["Tables"]["listings"]["Row"];
type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

/**
 * A visit request as displayed on the landlord's Visit Requests page
 * (#110, #111, #123), derived from `visit_requests`, `listings`, and
 * `profiles` in `src/types/database.ts`.
 */
export interface LandlordVisitRequest {
  id: VisitRequestRow["id"];
  listingId: VisitRequestRow["listing_id"];
  listingTitle: ListingRow["title"];
  listingAddress: ListingRow["address"];
  monthlyRent: ListingRow["monthly_rent"];
  renterId: VisitRequestRow["renter_id"];
  renterName: NonNullable<ProfileRow["full_name"]>;
  renterEmail: ProfileRow["email"];
  renterPhone: ProfileRow["contact_number"];
  renterOccupation: ProfileRow["occupation_status"];
  visitDate: VisitRequestRow["visit_date"];
  startTime: VisitRequestRow["start_time"];
  endTime: VisitRequestRow["end_time"];
  attendees: VisitRequestRow["attendees"];
  message: VisitRequestRow["message"];
  status: VisitStatus;
  declineReason: VisitRequestRow["decline_reason"];
  createdAt: VisitRequestRow["created_at"];
}

/**
 * A visit request as displayed on the renter's My Visits page (#114),
 * derived from `visit_requests`, `listings`, and `profiles` in
 * `src/types/database.ts`.
 */
export interface RenterVisitRequest {
  id: VisitRequestRow["id"];
  listingId: VisitRequestRow["listing_id"];
  /** False when the joined listing is null (archived or deleted, #275). */
  listingAvailable: boolean;
  listingTitle: ListingRow["title"];
  listingAddress: ListingRow["address"];
  monthlyRent: ListingRow["monthly_rent"] | null;
  landlordId: VisitRequestRow["landlord_id"];
  landlordName: NonNullable<ProfileRow["full_name"]>;
  landlordPhone: ProfileRow["contact_number"];
  visitDate: VisitRequestRow["visit_date"];
  startTime: VisitRequestRow["start_time"];
  endTime: VisitRequestRow["end_time"];
  attendees: VisitRequestRow["attendees"];
  message: VisitRequestRow["message"];
  status: VisitStatus;
  declineReason: VisitRequestRow["decline_reason"];
  createdAt: VisitRequestRow["created_at"];
}
