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
          <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            My Posted Listings
          </h2>
        </div>
      )}

      <div className="border-divider bg-surface flex flex-wrap items-center justify-between gap-2.5 rounded-xl border p-2.5">
        <div
          className="flex min-w-0 flex-wrap gap-1"
          aria-label="Listing filters"
          role="group"
        >
          {LISTINGS_TABS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              disabled={isFilterDisabled}
              aria-pressed={!isFilterDisabled && tab === value}
              onClick={() => setTab(value)}
              className="text-muted-foreground hover:bg-subtle aria-pressed:bg-accent aria-pressed:text-accent-foreground focus-visible:outline-ring inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:min-h-11"
            >
              {label}
              <span className="bg-background text-muted-foreground rounded-sm px-1.5 py-0.5 text-xs tabular-nums">
                {formatTabCount(value)}
              </span>
            </button>
          ))}
        </div>
        <label className="relative block w-full min-w-0 sm:w-48">
          <span className="sr-only">
            Search listings by title, address or price
          </span>
          <Search
            aria-hidden="true"
            className="text-accent-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
          />
          <input
            type="search"
            value={search}
            disabled={isFilterDisabled}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search listings"
            className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring h-10 w-full rounded-lg border pr-3 pl-8 text-sm focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60 pointer-coarse:text-base"
          />
        </label>
      </div>

      {/* Main Listing Area */}
      {loadError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            We couldn&apos;t load your listings. Refresh the page to try again.
          </p>
        </div>
      ) : initialListings.length === 0 && checklistView ? (
        /* In-place step-by-step checklist when unverified/pending with 0 listings */
        <div>
          <ListingChecklist view={checklistView} hideBackLink />
        </div>
      ) : initialListings.length === 0 ? (
        /* Verified landlord with 0 listings created yet */
        <div className="rounded-3xl border border-zinc-200 bg-white p-10 text-center shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-400">
            <Building2 className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-bold text-zinc-900 dark:text-zinc-100">
            No listings created yet
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
            Get started by posting your first boarding house or rental property
            to reach renters.
          </p>
          <div className="mt-5">
            <AddListingButton
              locked={addListingLocked}
              label="Create First Listing"
              className="bg-primary text-primary-foreground hover:bg-primary-hover inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors"
            />
          </div>
        </div>
      ) : tab === "with_inquiries" && inquiriesLoadError ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            We couldn&apos;t load your inquiries. Refresh the page to try again.
          </p>
        </div>
      ) : visibleListings.length > 0 ? (
        <div className="landlord-listings-table border-divider bg-surface rounded-xl border">
          <table role="table" aria-label="My listings" className="w-full">
            <thead role="rowgroup">
              <tr role="row">
                {[
                  "Property",
                  "Monthly rent",
                  "Rooms",
                  "Inquiries",
                  "Views",
                  "Status",
                  "Actions",
                ].map((label) => (
                  <th key={label} scope="col" role="columnheader">
                    {label}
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
            className="border-divider text-muted-foreground border-t px-3.5 py-2.5 text-xs"
          >
            Showing {visibleListings.length} of {initialListings.length}{" "}
            {initialListings.length === 1 ? "listing" : "listings"}
          </p>
        </div>
      ) : (
        /* Empty Filter / Search Result */
        <div className="rounded-3xl border-2 border-dashed border-zinc-200 bg-zinc-50/50 p-10 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            No properties found in this filter.
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
            Try selecting another filter status or clear your search term.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="bg-primary text-primary-foreground hover:bg-primary-hover mt-5 inline-flex h-10 items-center justify-center rounded-xl px-5 text-xs font-bold shadow-xs transition-colors"
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
}
