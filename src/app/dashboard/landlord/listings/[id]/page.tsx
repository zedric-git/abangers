import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import ListingDetailView from "@/components/ListingDetailView";
import ShareListingButton from "@/components/ShareListingButton";
import {
  LISTING_LOAD_ERROR_MESSAGE,
  lookupListing,
  MISSING_LISTING_REDIRECT_PATH,
} from "@/lib/listing-lookup";
import { listingRowToFormValues } from "@/lib/validations/listing";

export default async function LandlordListingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  // Fetch listing by ID scoped to authenticated landlord. maybeSingle, not
  // single: "no such listing" is no row, not an error, so it can't be mixed
  // up with a query that failed (#244).
  const lookup = lookupListing(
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

  const backLink = (
    <Link
      href="/dashboard/landlord"
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-[0.83rem] font-semibold hover:underline"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to my listings
    </Link>
  );

  // The query failed: the listing may well be there, so don't say it isn't.
  if (lookup.kind === "failed") {
    console.error("Error fetching listing:", lookup.error);
    return (
      <div className="space-y-4">
        {backLink}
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

  const { listing } = lookup;

  return (
    <div className="space-y-4">
      {backLink}

      <ListingDetailView
        audience="landlord"
        listing={listingRowToFormValues(listing)}
        shareButton={<ShareListingButton listing={listing} />}
        action={
          <Link
            href={`/dashboard/landlord/listings/${id}/edit`}
            className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-[41px] items-center justify-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-bold transition-colors focus-visible:outline-2 pointer-coarse:min-h-11"
          >
            <Pencil className="size-4" aria-hidden="true" />
            Edit listing
          </Link>
        }
      />
    </div>
  );
}
