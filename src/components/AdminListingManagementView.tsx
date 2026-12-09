"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Building2, MapPin, Search } from "lucide-react";
import {
  filterAdminListings,
  formatRent,
  roomsLabel,
  type AdminListing,
  type ListingStatusFilter,
} from "@/lib/admin-listings";
import { LISTING_STATUSES, listingStatusView } from "@/lib/listing-status-view";

interface AdminListingManagementViewProps {
  /** Every published listing, newest first, or null if they couldn't be read. */
  listings: AdminListing[] | null;
}

/**
 * The admin's Listing Management page (#310): every published listing,
 * with its landlord. Read only: there's no way to hide or remove someone
 * else's listing yet, so each row links to the listing's own page. The
 * data comes from src/lib/admin-listings.ts.
 *
 * A Client Component only for the search box and the status filter, which
 * filter the list in the browser.
 */
export default function AdminListingManagementView({
  listings,
}: AdminListingManagementViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ListingStatusFilter>("all");

  const shown = listings
    ? filterAdminListings(listings, searchQuery, statusFilter)
    : [];

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div>
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <span className="text-zinc-400 dark:text-zinc-500">Admin</span>
          <span className="text-zinc-400 dark:text-zinc-500">/</span>
          <span className="font-semibold text-purple-600 dark:text-purple-400">
            Listing Management
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Listing Management
          </h1>
          {listings && (
            <span className="inline-flex items-center rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-bold text-purple-600 dark:text-purple-400">
              {listings.length} published
            </span>
          )}
        </div>
        <p className="mt-1 max-w-xl text-xs text-zinc-500 sm:text-sm dark:text-zinc-400">
          Every published listing, newest first: what renters can see. Drafts
          and archived listings stay private to their landlord.
        </p>
      </div>

      {listings === null ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            We couldn&apos;t load the listings. Refresh the page to try again.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Search and status filter */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by title, address, city or landlord..."
                aria-label="Search listings by title, address, city or landlord"
                className="h-10 w-full rounded-xl border border-zinc-200 bg-white pr-4 pl-10 text-sm shadow-2xs focus:border-purple-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ListingStatusFilter)
              }
              aria-label="Filter by availability"
              className="h-10 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium shadow-2xs focus:border-purple-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
            >
              <option value="all">All Listings</option>
              {LISTING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {listingStatusView(status).label}
                </option>
              ))}
            </select>
          </div>

          {shown.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <Building2 className="h-6 w-6 text-zinc-400" />
              <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                {listings.length === 0
                  ? "No listings are published yet."
                  : "No listings match your search."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-2xs dark:border-zinc-800 dark:bg-zinc-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 bg-zinc-50 font-semibold text-zinc-600 uppercase dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Property & Landlord</th>
                    <th className="px-4 py-3">Type & Rooms</th>
                    <th className="px-4 py-3">Monthly Rent</th>
                    <th className="px-4 py-3">Availability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {shown.map((listing) => {
                    const status = listingStatusView(
                      listing.availabilityStatus,
                    );
                    return (
                      <tr
                        key={listing.id}
                        className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/30"
                      >
                        <td className="px-4 py-3.5">
                          <Link
                            href={`/listings/${encodeURIComponent(listing.id)}`}
                            className="font-bold text-zinc-900 hover:text-purple-700 hover:underline dark:text-zinc-100 dark:hover:text-purple-300"
                          >
                            {listing.title}
                          </Link>
                          <div className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                            <MapPin className="h-3 w-3 shrink-0" />
                            {listing.city
                              ? `${listing.address}, ${listing.city}`
                              : listing.address}
                          </div>
                          <div className="text-[11px] font-medium text-purple-600 dark:text-purple-400">
                            Owner: {listing.landlordName ?? "No name yet"}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-zinc-700 dark:text-zinc-300">
                            {listing.propertyType ?? "Type not set"}
                          </div>
                          <div className="text-[11px] whitespace-nowrap text-zinc-500 dark:text-zinc-400">
                            {roomsLabel(
                              listing.availableRooms,
                              listing.totalRooms,
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-bold whitespace-nowrap text-zinc-900 dark:text-zinc-100">
                          {formatRent(listing.monthlyRent)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${status.badgeClassName}`}
                          >
                            {status.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
