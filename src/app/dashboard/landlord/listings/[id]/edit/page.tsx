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
      <div className="mx-auto max-w-6xl space-y-6">
        <Link
          href="/dashboard/landlord"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600 transition-colors hover:text-zinc-900 sm:text-sm dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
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
          className="mx-auto flex max-w-6xl items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900 sm:text-sm dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <p>
            This draft needs all required details (such as city, photos, and map
            pin) before it can be published. Complete the form and click Preview
            Listing to publish.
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
