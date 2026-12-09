import { createClient } from "@/lib/supabase/server";
import AddListingButton from "@/components/AddListingButton";
import LandlordListingsView from "@/components/LandlordListingsView";
import VerificationBanner from "@/components/VerificationBanner";
import {
  loadLandlordStatus,
  type LandlordStatus,
} from "@/lib/auth/landlord-status";
import {
  isAddListingLocked,
  newListingPageView,
} from "@/lib/landlord-status-view";
import { loadLandlordListingStats } from "@/lib/listings/views";
import { Listing } from "@/types/listing";

export default async function LandlordDashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let listings: Listing[] = [];
  let viewsByListing: Record<string, number> | null = {};
  let inquiriesByListing: Record<string, number> | null = {};
  // The listings couldn't be read: the list says so instead of showing the
  // "No listings created yet" empty state (#232).
  let listingsLoadError = false;
  // Where the landlord stands (#205): the banner, and the lock on Add New
  // Listing. null if it couldn't be read.
  let status: LandlordStatus | null = null;

  if (user) {
    const [listingsResult, landlordStatus] = await Promise.all([
      supabase
        .from("listings")
        .select("*")
        .eq("landlord_id", user.id)
        .order("created_at", { ascending: false }),
      loadLandlordStatus(supabase, user.id),
    ]);

    if (listingsResult.error) {
      console.error("Error fetching landlord listings:", listingsResult.error);
      listingsLoadError = true;
    }
    listings = listingsResult.data ?? [];
    status = landlordStatus;

    if (listings.length > 0) {
      const stats = await loadLandlordListingStats(
        supabase,
        listings.map((l) => l.id),
      );
      viewsByListing = stats.viewsByListing;
      inquiriesByListing = stats.inquiriesByListing;
    }
  }

  const addListingLocked = isAddListingLocked(status);
  const isVerified = status?.verification === "verified";

  // Compute whether in-place checklist will be shown instead of listings
  const checklistView = newListingPageView(status);
  const showInPlaceChecklist =
    listings.length === 0 && checklistView.show !== "form";

  return (
    <div className="w-full space-y-4 sm:space-y-5">
      <div className="flex justify-end">
        <h1 className="sr-only">My listings</h1>
        <AddListingButton locked={addListingLocked} />
      </div>

      {/* Not verified / Pending / Rejected (#205); nothing once verified, or
          when the checklist is already rendered in-place below */}
      {!showInPlaceChecklist && <VerificationBanner status={status} />}

      {/* Posted Listings Section (Persistent filter pills, search bar, and in-place checklist) */}
      <LandlordListingsView
        initialListings={listings}
        viewsByListing={viewsByListing}
        inquiriesByListing={inquiriesByListing}
        addListingLocked={addListingLocked}
        loadError={listingsLoadError}
        checklistView={showInPlaceChecklist ? checklistView : null}
        isVerified={isVerified}
      />
    </div>
  );
}
