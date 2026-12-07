import { listingStatusView } from "@/lib/listing-status-view";
import type { Listing } from "@/types/listing";

/**
 * The landlord dashboard's listings toolbar (#232): the status pills and
 * the search box. Pure functions, so they can be unit-tested
 * (filter-landlord-listings.test.ts).
 *
 * The filtering runs in the browser over the listings the page already
 * loaded: they're only the landlord's own (RLS), and a landlord has a
 * handful, so there's no need for a new query.
 */

export type ListingsTab =
  "all" | "active" | "with_inquiries" | "occupied" | "archived" | "draft";

/** The 6 tabs spanning the grid width in the prototype. */
export const LISTINGS_TABS: { value: ListingsTab; label: string }[] = [
  { value: "all", label: "All Listings" },
  { value: "active", label: "Active" },
  { value: "with_inquiries", label: "With Inquiries" },
  { value: "occupied", label: "Occupied" },
  { value: "archived", label: "Archived" },
  { value: "draft", label: "Drafts" },
];

/** The columns the toolbar looks at; the tests pass just these. */
export type FilterableListing = Pick<
  Listing,
  "title" | "address" | "city" | "availability_status"
> & {
  visibility?: string | null;
  inquiriesCount?: number;
};

/**
 * Whether `listing` belongs on `tab`.
 *
 * - "all" includes all listings owned by the landlord (published, drafts, and archived).
 * - "archived" includes only listings with visibility = "archived".
 * - "draft" includes only listings with visibility = "draft".
 * - "active", "occupied", and "with_inquiries" count ONLY published listings
 *   (defaulting to published if missing). Drafts and archived listings never
 *   count under those tabs, matching the dashboard's Active Listings card.
 */
function isOnTab(listing: FilterableListing, tab: ListingsTab): boolean {
  if (tab === "all") {
    return true;
  }
  const visibility = listing.visibility ?? "published";
  if (tab === "archived") {
    return visibility === "archived";
  }
  if (tab === "draft") {
    return visibility === "draft";
  }
  if (visibility !== "published") {
    return false;
  }
  if (tab === "with_inquiries") {
    return (listing.inquiriesCount ?? 0) > 0;
  }
  return listingStatusView(listing.availability_status).group === tab;
}

/**
 * Whether the title, address or city contains `search`, ignoring case and
 * spaces at either end. An empty search matches every listing.
 */
function matchesSearch(listing: FilterableListing, search: string): boolean {
  const query = search.trim().toLowerCase();
  if (query === "") {
    return true;
  }
  return [listing.title, listing.address, listing.city ?? ""].some((field) =>
    field.toLowerCase().includes(query),
  );
}

/** The listings on `tab` that match `search`, in the order they came in. */
export function filterLandlordListings<T extends FilterableListing>(
  listings: T[],
  filters: { tab: ListingsTab; search: string },
): T[] {
  return listings.filter(
    (listing) =>
      isOnTab(listing, filters.tab) && matchesSearch(listing, filters.search),
  );
}

/**
 * How many listings each tab has. The search doesn't change these.
 * The dashboard's Active Listings card uses the same number as the Active tab.
 */
export function countListingsByTab(
  listings: FilterableListing[],
): Record<ListingsTab, number> {
  return {
    all: listings.length,
    active: listings.filter((listing) => isOnTab(listing, "active")).length,
    with_inquiries: listings.filter((listing) =>
      isOnTab(listing, "with_inquiries"),
    ).length,
    occupied: listings.filter((listing) => isOnTab(listing, "occupied")).length,
    archived: listings.filter((listing) => isOnTab(listing, "archived")).length,
    draft: listings.filter((listing) => isOnTab(listing, "draft")).length,
  };
}
