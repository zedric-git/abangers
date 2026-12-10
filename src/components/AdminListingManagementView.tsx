"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Search } from "lucide-react";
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
  const hasFilters = searchQuery.trim() !== "" || statusFilter !== "all";

  return (
    <div className="min-w-0">
      <h1 className="sr-only">Listing Management</h1>

      {listings === null ? (
        <div
          role="alert"
          className="border-divider-strong bg-error-bg text-error-text flex items-start gap-2.5 rounded-sm border px-4 py-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            We couldn&apos;t load the listings. Refresh the page to try again.
          </p>
        </div>
      ) : (
        <section
          aria-label="Listings"
          className="admin-management border-divider bg-surface overflow-hidden rounded-sm border"
        >
          <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
            <div className="relative min-w-0 flex-[0_1_340px] max-[460px]:flex-[1_1_100%]">
              <Search
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-[11px] size-4 -translate-y-1/2"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by title, landlord, or address"
                aria-label="Search listings"
                className="border-divider-strong bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-9 w-full rounded-sm border py-1.5 pr-2.5 pl-[34px] text-sm focus-visible:outline-2 max-[780px]:min-h-11 max-[460px]:text-base"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ListingStatusFilter)
              }
              aria-label="Filter by availability"
              className="border-divider-strong bg-background text-foreground focus-visible:outline-ring min-h-9 rounded-sm border px-2.5 py-1.5 text-sm focus-visible:outline-2 max-[780px]:min-h-11 max-[460px]:text-base"
            >
              <option value="all">All statuses</option>
              {LISTING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {listingStatusView(status).label}
                </option>
              ))}
            </select>

            <span
              role="status"
              className="text-muted-foreground ml-auto text-[0.8125rem] whitespace-nowrap tabular-nums"
            >
              {shown.length.toLocaleString("en-PH")} of{" "}
              {listings.length.toLocaleString("en-PH")} listings
            </span>
          </div>

          <table role="table" aria-label="Listings">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  Listing
                </th>
                <th role="columnheader" scope="col">
                  Type &amp; rooms
                </th>
                <th
                  role="columnheader"
                  scope="col"
                  className="admin-management-value"
                >
                  Monthly rent
                </th>
                <th role="columnheader" scope="col">
                  Status
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {shown.length === 0 ? (
                <tr role="row" className="admin-management-empty">
                  <td
                    role="cell"
                    colSpan={4}
                    className="px-4 py-[26px] text-center"
                  >
                    <strong className="block font-[680]">
                      {listings.length === 0
                        ? "No listings published yet"
                        : "No listings found"}
                    </strong>
                    <small className="text-muted-foreground mt-1 block text-xs">
                      {listings.length === 0
                        ? "Published listings will appear here."
                        : "Try a different search or filter."}
                    </small>
                    {hasFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setStatusFilter("all");
                        }}
                        className="border-divider-strong bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring mt-3 inline-flex min-h-9 cursor-pointer items-center justify-center rounded-sm border px-3 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 max-[780px]:min-h-11"
                      >
                        Clear filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                shown.map((listing) => {
                  const status = listingStatusView(listing.availabilityStatus);
                  const statusTone =
                    status.group === "occupied"
                      ? "text-error-text"
                      : status.status === "almost_full"
                        ? "text-warn"
                        : "text-good";
                  const location = listing.city
                    ? `${listing.address}, ${listing.city}`
                    : listing.address;

                  return (
                    <tr role="row" key={listing.id}>
                      <th
                        scope="row"
                        role="rowheader"
                        className="admin-management-subject font-normal wrap-anywhere"
                      >
                        <Link
                          href={`/listings/${encodeURIComponent(listing.id)}`}
                          className="hover:text-accent-foreground focus-visible:outline-ring font-[680] hover:underline focus-visible:outline-2"
                        >
                          {listing.title}
                        </Link>
                        <small className="text-muted-foreground mt-0.5 block text-xs">
                          {listing.landlordName ?? "No name yet"} &middot;{" "}
                          {location}
                        </small>
                      </th>
                      <td role="cell" data-label="Type & rooms">
                        {listing.propertyType ?? "Type not set"}
                        <small className="text-muted-foreground mt-0.5 block text-xs tabular-nums">
                          {roomsLabel(
                            listing.availableRooms,
                            listing.totalRooms,
                          )}
                        </small>
                      </td>
                      <td
                        role="cell"
                        data-label="Monthly rent"
                        className="admin-management-value font-[650] tabular-nums"
                      >
                        {formatRent(listing.monthlyRent)}
                      </td>
                      <td role="cell" data-label="Status">
                        <span
                          className={`text-[0.79rem] font-[670] whitespace-nowrap ${statusTone}`}
                        >
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
