import { redirect } from "next/navigation";
import { AlertCircle, RefreshCw } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import FavoriteButton from "@/components/FavoriteButton";
import ListingDetailView from "@/components/ListingDetailView";
import RenterListingDetailHeader from "@/components/RenterListingDetailHeader";
import ShareListingButton from "@/components/ShareListingButton";
import SignedInOnly from "@/components/SignedInOnly";
import { getActiveBookingForListing } from "@/lib/create-booking";
import { getActiveVisitRequestForListing } from "@/lib/create-visit-request";
import {
  LISTING_LOAD_ERROR_MESSAGE,
  lookupListing,
  missingRenterListingRedirectPath,
} from "@/lib/listing-lookup";
import { recordListingView } from "@/lib/listings/views";
import { listingRowToFormValues } from "@/lib/validations/listing";
import { getLandlordAvailability } from "@/lib/visit-availability";
import type { Listing } from "@/types/listing";

export const dynamic = "force-dynamic";

interface RenterListingDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function RenterListingDetailPage({
  params,
  searchParams,
}: RenterListingDetailPageProps) {
  const { id } = await params;
  const resolvedSearchParams = await searchParams;
  const from =
    typeof resolvedSearchParams.from === "string"
      ? resolvedSearchParams.from
      : undefined;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  // Ensure user is a renter
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role === "landlord") {
    redirect("/dashboard/landlord");
  } else if (profile?.role === "admin") {
    redirect("/dashboard/admin");
  }

  // Fetch listing data
  const lookup = lookupListing<Listing>(
    await supabase.from("listings").select("*").eq("id", id).maybeSingle(),
  );

  // Deleted or mistyped id in the URL: back to the list the renter came
  // from, with a note saying why, instead of a 404 page (#244, #309).
  if (lookup.kind === "missing") {
    redirect(missingRenterListingRedirectPath(from));
  }

  if (lookup.kind === "failed") {
    console.error("Error fetching listing:", lookup.error);
    return (
      <div className="space-y-6">
        <SignedInOnly />
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <p>{LISTING_LOAD_ERROR_MESSAGE}</p>
          </div>
          <div className="mt-4">
            <Link
              href={
                from === "favorites"
                  ? "/dashboard/renter/favorites"
                  : "/dashboard/renter"
              }
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Return
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const listing = lookup.listing;
  const formValues = listingRowToFormValues(listing);

  // Load favorite state, landlord's visiting hours (#106), any existing
  // active visit request (#108), any active booking (#128), and record a
  // unique view for this renter (#281) in parallel.
  const [favoriteRes, availResult, activeVisitRequest, activeBooking] =
    await Promise.all([
      supabase
        .from("favorites")
        .select("listing_id")
        .eq("renter_id", user.id)
        .eq("listing_id", listing.id)
        .maybeSingle(),
      getLandlordAvailability(supabase, listing.landlord_id),
      getActiveVisitRequestForListing(supabase, user.id, listing.id),
      getActiveBookingForListing(supabase, user.id, listing.id),
      profile?.role === "renter"
        ? recordListingView(supabase, listing.id, user.id)
        : Promise.resolve(),
    ]);

  if (favoriteRes.error) {
    console.error("Error checking the favorite:", favoriteRes.error);
  }

  return (
    <div className="space-y-6 pb-12">
      <SignedInOnly />

      {/* Breadcrumb, the way back, Chat Landlord, Book Visit (#108), and Confirm Reservation (#128) */}
      <RenterListingDetailHeader
        listingId={listing.id}
        title={listing.title}
        from={from}
        landlordContact={listing.contact_info}
        monthlyRent={listing.monthly_rent}
        availableRooms={listing.available_rooms}
        availabilityStatus={listing.availability_status}
        visitAvailability={availResult.availability}
        visitAvailabilityLoadError={!availResult.ok}
        activeVisitRequest={activeVisitRequest}
        activeBooking={activeBooking}
      />

      {/* The listing: its title (shown once, #309), photos and details.
          Save sits next to its tags: the one save button (#96), which
          shows an error and puts the heart back if saving fails. */}
      <div className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <ListingDetailView
          listing={formValues}
          audience="renter"
          action={
            <FavoriteButton
              listingId={listing.id}
              initialFavorited={favoriteRes.data !== null}
              userRole="renter"
              variant="detail"
            />
          }
          // Share (#334), before Save: it shares /listings/<id>, which
          // anyone can open, not this dashboard page.
          shareButton={<ShareListingButton listing={listing} />}
        />
      </div>
    </div>
  );
}
