import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import LandlordListingForm from "@/components/LandlordListingForm";
import {
  LISTING_LOAD_ERROR_MESSAGE,
  lookupListing,
  MISSING_LISTING_REDIRECT_PATH,
} from "@/lib/listing-lookup";
import {
  listingRowToFormValues,
  parseListingVisibility,
} from "@/lib/validations/listing";
import type { Listing } from "@/types/listing";

export default async function EditListingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  const showCompleteToPublishNote = notice === "complete-to-publish";
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  // Fetch existing listing from database for editing. maybeSingle, not
  // single: "no such listing" is no row, not an error, so it can't be
  // mixed up with a query that failed (#244).
  const lookup = lookupListing<Listing>(
    await supabase
      .from("listings")
      .select("*")
      .eq("id", id)
      .eq("landlord_id", user.id)
      .maybeSingle(),
  );

  // Deleted, another landlord's, or the id in the URL is wrong: back to My
  // Posted Listings, with a note saying why, instead of a 404 page.
  if (lookup.kind === "missing") {
    redirect(MISSING_LISTING_REDIRECT_PATH);
  }

  // The query failed: the listing may well be there, so don't say it
  // isn't, and don't open an empty form that could be saved over it.
  if (lookup.kind === "failed") {
    console.error("Error fetching listing:", lookup.error);
    return (
      <div className="space-y-4">
        <Link
          href="/dashboard/landlord"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-[0.83rem] font-semibold hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to my listings
        </Link>
        <div
          role="alert"
          className="bg-danger-bg text-danger flex items-start gap-2.5 rounded-lg px-4 py-3.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{LISTING_LOAD_ERROR_MESSAGE}</p>
        </div>
      </div>
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, contact_number")
    .eq("id", user.id)
    .maybeSingle();

  // listingRowToFormValues passes the saved values through as they are
  // (null becomes undefined), so a listing with 0 available rooms opens
  // with 0. The form fills in its own defaults for empty columns (#231).
  return (
    <div className="space-y-4">
      {showCompleteToPublishNote && (
        <div
          role="status"
          className="bg-warn-bg text-warn flex items-start gap-2.5 rounded-lg px-3.5 py-2.5 text-sm"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            This draft needs all required details (such as city, photos, and map
            pin) before it can be published. Complete the form and click Preview
            listing to publish.
          </p>
        </div>
      )}
      <LandlordListingForm
        listingId={id}
        isEditing={true}
        initialVisibility={parseListingVisibility(lookup.listing.visibility)}
        initialValues={listingRowToFormValues(lookup.listing)}
        defaultContactName={profile?.full_name ?? undefined}
        defaultContactPhone={profile?.contact_number ?? undefined}
      />
    </div>
  );
}
