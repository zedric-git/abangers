"use client";

import Link from "next/link";
import { ArrowLeft, MessageSquare } from "lucide-react";
import BookVisitDialog from "@/components/BookVisitDialog";
import ConfirmReservationDialog from "@/components/ConfirmReservationDialog";
import type { ActiveBookingSummary } from "@/lib/create-booking";
import type { ActiveVisitRequestSummary } from "@/lib/create-visit-request";
import type { LandlordVisitAvailability } from "@/lib/visit-availability";

interface RenterListingDetailHeaderProps {
  /** The listing's title, for the breadcrumb. */
  title: string;
  /** The listing's ID, for linking to in-platform chat, visits, and reservations. */
  listingId?: string;
  /** "favorites" when the renter opened the listing from Favorites. */
  from?: string;
  landlordContact?: string | null;
  monthlyRent?: number;
  availableRooms?: number;
  availabilityStatus?: string;
  visitAvailability?: LandlordVisitAvailability | null;
  visitAvailabilityLoadError?: boolean;
  activeVisitRequest?: ActiveVisitRequestSummary | null;
  activeBooking?: ActiveBookingSummary | null;
}

/**
 * The top of the renter's listing page (#291): the breadcrumb, the way
 * back, and a bar with Chat Landlord, Book Visit (#108), and Confirm Reservation (#128).
 *
 * The listing's title, its tags and the Save button are in
 * ListingDetailView, under this, so they show once (#309).
 */
export default function RenterListingDetailHeader({
  title,
  listingId,
  from,
  monthlyRent = 0,
  availableRooms = 0,
  availabilityStatus = "available",
  visitAvailability = null,
  visitAvailabilityLoadError = false,
  activeVisitRequest = null,
  activeBooking = null,
}: RenterListingDetailHeaderProps) {
  const backHref =
    from === "favorites" ? "/dashboard/renter/favorites" : "/dashboard/renter";
  const backLabel =
    from === "favorites" ? "Back to Favorites" : "Back to All Boarding Houses";
  const sectionLabel = from === "favorites" ? "Favorites" : "Find a Place";

  const chatHref = listingId
    ? `/dashboard/renter/messages?listing=${listingId}`
    : "/dashboard/renter/messages";

  return (
    <div className="space-y-4">
      {/* 1. Breadcrumb */}
      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
        <span>Renter</span>
        <span className="text-zinc-400 dark:text-zinc-600">/</span>
        <Link
          href={backHref}
          className="transition-colors hover:text-zinc-900 dark:hover:text-zinc-100"
        >
          {sectionLabel}
        </Link>
        <span className="text-zinc-400 dark:text-zinc-600">/</span>
        <span className="truncate font-semibold text-purple-600 dark:text-purple-400">
          {title}
        </span>
      </div>

      {/* 2. Back Navigation Link */}
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 transition-colors hover:text-purple-600 sm:text-sm dark:text-zinc-300 dark:hover:text-purple-400"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </Link>
      </div>

      {/* 3. Callout Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-purple-100 bg-purple-50/25 px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between dark:border-purple-900/30 dark:bg-purple-950/15">
        <p className="text-xs font-medium text-zinc-700 sm:text-sm dark:text-zinc-300">
          Interested in this boarding house?{" "}
          <span className="font-semibold text-purple-700 dark:text-purple-400">
            Get in touch with the landlord.
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <Link
            href={chatHref}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-xl border border-purple-200 bg-white px-3.5 text-xs font-bold text-purple-700 shadow-2xs transition-colors hover:bg-purple-50 dark:border-purple-800 dark:bg-zinc-900 dark:text-purple-300 dark:hover:bg-purple-950/50"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat Landlord</span>
          </Link>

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
        </div>
      </div>
    </div>
  );
}
