"use client";

import Link from "next/link";
import { ArrowLeft, MessageSquare } from "lucide-react";

interface RenterListingDetailHeaderProps {
  /** The listing's title, for the breadcrumb. */
  title: string;
  /** The listing's ID, for linking to in-platform chat. */
  listingId?: string;
  /** "favorites" when the renter opened the listing from Favorites. */
  from?: string;
  landlordContact?: string | null;
}

/**
 * The top of the renter's listing page (#291): the breadcrumb, the way
 * back, and a bar with Chat Landlord.
 *
 * The listing's title, its tags and the Save button are in
 * ListingDetailView, under this, so they show once (#309). The Book
 * Visit dialog that used to be here is gone: it said "sent" even when
 * the request failed. #108 builds the real visit-request form.
 *
 * A Client Component for the Chat dialog.
 */
export default function RenterListingDetailHeader({
  title,
  listingId,
  from,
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

      {/* 3. Callout Banner (Matches Pic 1 prototype) */}
      <div className="flex flex-col gap-3 rounded-2xl border border-purple-100 bg-purple-50/25 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-purple-900/30 dark:bg-purple-950/15">
        <p className="text-xs font-medium text-zinc-700 sm:text-sm dark:text-zinc-300">
          Interested in this boarding house?{" "}
          <span className="font-semibold text-purple-700 dark:text-purple-400">
            Get in touch with the landlord.
          </span>
        </p>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={chatHref}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-purple-700"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Chat Landlord</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
