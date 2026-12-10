"use client";

import { useState } from "react";
import { AlertCircle, Building2, Search } from "lucide-react";
import { Listing } from "@/types/listing";
import AddListingButton from "@/components/AddListingButton";
import LandlordListingRow from "@/components/LandlordListingRow";
import ListingChecklist from "@/components/ListingChecklist";
import type { NewListingPageView } from "@/lib/landlord-status-view";
import {
  countListingsByTab,
  filterLandlordListings,
  LISTINGS_TABS,
  type ListingsTab,
} from "@/lib/filter-landlord-listings";

interface LandlordListingsViewProps {
  initialListings: Listing[];
  /** Live unique renter view counts keyed by listing ID, or null if the read failed (#282). */
  viewsByListing?: Record<string, number> | null;
  /** Live inquiry (conversation) counts keyed by listing ID, or null if the read failed (#282). */
  inquiriesByListing?: Record<string, number> | null;
  /** The landlord can't post yet, so "Create First Listing" shows a lock (#205). */
  addListingLocked: boolean;
  /** The listings couldn't be read, so say that instead of "No listings created yet". */
  loadError?: boolean;
  /**
   * Show the "My Posted Listings" heading. The My Posted Listings page
   * turns it off, since its page title already says it (#239).
   */
  showHeading?: boolean;
  /** When unverified with 0 listings, render the checklist in-place */
  checklistView?: Exclude<NewListingPageView, { show: "form" }> | null;
  /** Whether the landlord account is verified. For unverified/pending accounts, filter pills are disabled and rendered in grey. */
  isVerified?: boolean;
}

export default function LandlordListingsView({
  initialListings,
  viewsByListing = {},
  inquiriesByListing = {},
  addListingLocked,
  loadError = false,
  showHeading = false,
  checklistView = null,
  isVerified = true,
}: LandlordListingsViewProps) {
  // The toolbar (#232): the tab and the search filter the listings the
  // page already loaded (see filter-landlord-listings.ts).
  const [tab, setTab] = useState<ListingsTab>("all");
  const [search, setSearch] = useState("");

  const inquiriesLoadError = inquiriesByListing === null;

  const listingsWithStats = initialListings.map((listing) => ({
    ...listing,
    inquiriesCount:
      inquiriesByListing === null ? 0 : (inquiriesByListing[listing.id] ?? 0),
  }));

  const tabCounts = countListingsByTab(listingsWithStats);
  const visibleListings = filterLandlordListings(listingsWithStats, {
    tab,
    search,
  });

  const formatTabCount = (value: ListingsTab): string | number =>
    value === "with_inquiries" && inquiriesLoadError ? "–" : tabCounts[value];

  const clearFilters = () => {
    setTab("all");
    setSearch("");
  };

  const isFilterDisabled = !isVerified;

  return (
    <div className="space-y-4">
      {showHeading && (
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">My listings</h2>
        </div>
      )}

      {/* Main Listing Panel: unified toolbar + table/empty state */}
      {loadError ? (
        <div
          role="alert"
          className="bg-danger-bg text-danger flex items-start gap-2.5 rounded-lg px-4 py-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            We couldn&apos;t load your listings. Refresh the page to try again.
          </p>
        </div>
      ) : initialListings.length === 0 && checklistView ? (
        <div>
          <ListingChecklist view={checklistView} hideBackLink />
        </div>
      ) : (
        <section
          aria-label="Rental listings"
          className="surface-depth border-divider bg-surface rounded-xl border"
        >
          <div className="border-divider flex flex-wrap items-center justify-between gap-2.5 border-b px-3 py-2.5">
            <div
              className="flex min-w-0 flex-wrap items-center gap-1"
              aria-label="Listing status"
              role="group"
            >
              {LISTINGS_TABS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  disabled={isFilterDisabled}
                  aria-pressed={!isFilterDisabled && tab === value}
                  onClick={() => setTab(value)}
                  className="text-muted-foreground hover:bg-subtle hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground focus-visible:outline-ring inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[0.81rem] font-semibold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:min-h-11"
                >
                  {label}
                  <span className="text-[0.72rem] tabular-nums opacity-75">
                    {formatTabCount(value)}
                  </span>
                </button>
              ))}
            </div>
            <label className="relative block w-full min-w-0 sm:w-52">
              <span className="sr-only">
                Search listings by title, address or price
              </span>
              <Search
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
              />
              <input
                type="search"
                value={search}
                disabled={isFilterDisabled}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search listings"
                className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-[40px] w-full rounded-[7px] border pr-3 pl-8 text-[0.81rem] focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:text-base"
              />
            </label>
          </div>

          {initialListings.length === 0 ? (
            <div className="grid justify-items-center gap-2 px-4 py-10 text-center">
              <Building2
                className="text-accent-foreground size-7"
                aria-hidden="true"
              />
              <h3 className="text-base font-bold">No listings created yet</h3>
              <p className="text-muted-foreground max-w-sm text-sm">
                Get started by posting your first boarding house or rental
                property to reach renters.
              </p>
              <div className="mt-2">
                <AddListingButton
                  locked={addListingLocked}
                  label="Create first listing"
                />
              </div>
            </div>
          ) : tab === "with_inquiries" && inquiriesLoadError ? (
            <div
              role="alert"
              className="bg-danger-bg text-danger m-3 flex items-start gap-2.5 rounded-lg px-4 py-3 text-sm"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <p>
                We couldn&apos;t load your inquiries. Refresh the page to try
                again.
              </p>
            </div>
          ) : visibleListings.length > 0 ? (
            <div className="landlord-listings-table">
              <table role="table" aria-label="My listings" className="w-full">
                <thead role="rowgroup">
                  <tr role="row">
                    {[
                      "Listing",
                      "Monthly rent",
                      "Rooms",
                      "Inquiries",
                      "Views",
                      "Status",
                      "Actions",
                    ].map((label) => (
                      <th key={label} scope="col" role="columnheader">
                        {label === "Actions" ? (
                          <span className="sr-only">Actions</span>
                        ) : (
                          label
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {visibleListings.map((listing) => (
                    <LandlordListingRow
                      key={listing.id}
                      listing={listing}
                      viewsCount={
                        viewsByListing === null
                          ? null
                          : (viewsByListing[listing.id] ?? 0)
                      }
                      inquiriesCount={
                        inquiriesByListing === null
                          ? null
                          : (inquiriesByListing[listing.id] ?? 0)
                      }
                    />
                  ))}
                </tbody>
              </table>
              <p
                role="status"
                className="border-divider text-muted-foreground border-t px-4 py-2.5 text-xs tabular-nums"
              >
                {visibleListings.length === initialListings.length
                  ? `${visibleListings.length} ${visibleListings.length === 1 ? "listing" : "listings"}`
                  : `Showing ${visibleListings.length} of ${initialListings.length} ${initialListings.length === 1 ? "listing" : "listings"}`}
              </p>
            </div>
          ) : (
            <div className="grid justify-items-center gap-1.5 px-4 py-10 text-center">
              <h3 className="text-base font-bold">No listings found</h3>
              <p className="text-muted-foreground max-w-sm text-sm">
                Try a different search or filter.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="border-divider bg-surface text-foreground hover:bg-subtle focus-visible:outline-ring mt-2 inline-flex min-h-[41px] cursor-pointer items-center justify-center rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2"
              >
                Clear filters
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
