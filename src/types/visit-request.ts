import type { VisitStatus } from "@/lib/visit-status";

/**
 * A visit request as displayed on the landlord's Visit Requests page
 * (#110, #111, #123), derived from `visit_requests`, `listings`, and
 * `profiles` in `src/types/database.ts`.
 */
export interface LandlordVisitRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  listingAddress: string;
  monthlyRent: number;
  renterId: string;
  renterName: string;
  renterEmail: string | null;
  renterPhone: string | null;
  renterOccupation: string | null;
  visitDate: string;
  startTime: string;
  endTime: string;
  attendees: number;
  message: string | null;
  status: VisitStatus;
  declineReason: string | null;
  createdAt: string;
}

/**
 * A visit request as displayed on the renter's My Visits page (#114),
 * derived from `visit_requests`, `listings`, and `profiles` in
 * `src/types/database.ts`.
 */
export interface RenterVisitRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  listingAddress: string;
  monthlyRent: number;
  landlordId: string;
  landlordName: string;
  landlordPhone: string | null;
  visitDate: string;
  startTime: string;
  endTime: string;
  attendees: number;
  message: string | null;
  status: VisitStatus;
  declineReason: string | null;
  createdAt: string;
}
