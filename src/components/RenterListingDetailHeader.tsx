"use client";

import Link from "next/link";
import { MessageSquare } from "lucide-react";
import BookVisitDialog from "@/components/BookVisitDialog";
import ConfirmReservationDialog from "@/components/ConfirmReservationDialog";
import type { ActiveBookingSummary } from "@/lib/create-booking";
import type { ActiveVisitRequestSummary } from "@/lib/create-visit-request";
import type { LandlordVisitAvailability } from "@/lib/visit-availability";

interface RenterListingDetailHeaderProps {
  /** The listing's title, for visit and reservation dialogs. */
  title: string;
  /** The listing's ID, for linking to in-platform chat, visits, and reservations. */
  listingId?: string;
  monthlyRent?: number;
  availableRooms?: number;
  availabilityStatus?: string;
  visitAvailability?: LandlordVisitAvailability | null;
  visitAvailabilityLoadError?: boolean;
  activeVisitRequest?: ActiveVisitRequestSummary | null;
  activeBooking?: ActiveBookingSummary | null;
}

/**
 * The renter's listing actions (#291):
 * Chat Landlord, Book Visit (#108), and Confirm Reservation (#128).
 *
 * The listing's title, its tags and the Save button are in
 * the detail view's header (#309).
 */
export default function RenterListingDetailHeader({
  title,
  listingId,
  monthlyRent = 0,
  availableRooms = 0,
  availabilityStatus = "available",
  visitAvailability = null,
  visitAvailabilityLoadError = false,
  activeVisitRequest = null,
  activeBooking = null,
}: RenterListingDetailHeaderProps) {
  const chatHref = listingId
    ? `/dashboard/renter/messages?listing=${listingId}`
    : "/dashboard/renter/messages";

  return (
    <div className="grid gap-2">
      {listingId && availabilityStatus !== "fully_occupied" && (
        <BookVisitDialog
          listingId={listingId}
          listingTitle={title}
          availability={visitAvailability}
          availabilityLoadError={visitAvailabilityLoadError}
          activeRequest={activeVisitRequest}
        />
      )}

      {listingId && (
        <ConfirmReservationDialog
          listingId={listingId}
          listingTitle={title}
          monthlyRent={monthlyRent}
          availableRooms={availableRooms}
          availabilityStatus={availabilityStatus}
          activeBooking={activeBooking}
        />
      )}
      <Link
        href={chatHref}
        className="btn-surface-depth border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border px-4 text-sm font-bold transition-colors focus-visible:outline-2"
      >
        <MessageSquare aria-hidden="true" className="size-4" />
        Chat landlord
      </Link>
    </div>
  );
}
