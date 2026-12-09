import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { dashboardFor, parseRole } from "@/lib/auth/post-login";
import type { Role } from "@/lib/validations/auth";
import GuestContactPrompt from "@/components/GuestContactPrompt";
import ListingDetailView from "@/components/ListingDetailView";
import PublicTopBar from "@/components/PublicTopBar";
import ShareListingButton from "@/components/ShareListingButton";
import SignedInOnly from "@/components/SignedInOnly";
import {
  LISTING_LOAD_ERROR_MESSAGE,
  lookupListing,
  MISSING_PUBLIC_LISTING_REDIRECT_PATH,
  type ListingLookup,
} from "@/lib/listing-lookup";
import {
  LISTING_PAGE_FALLBACK_TITLE,
  listingLinkPreview,
} from "@/lib/listing-link-preview";
import { loadPublicListing } from "@/lib/public-listings";
import {
  listingRowToFormValues,
  type ListingRowForView,
} from "@/lib/validations/listing";
import type { Listing } from "@/types/listing";

/**
 * A listing's page, /listings/<id>: the link people share (#333).
 * - Guests see the listing without the landlord's contact info, and a
 *   prompt to sign up in its place. So does a signed-in user with no
 *   usable role.
 * - Renters go to their dashboard's page for the listing (#291).
 * - Landlords and admins see everything, contact info included.
 * Messenger and Facebook show a preview of the link (generateMetadata).
 */

interface ListingPageProps {
  params: Promise<{ id: string }>;
}

/**
 * The listing as a guest sees it: the public columns only, never `*`
 * (#333, #338). The link preview and a guest's page both need it, so
 * React's `cache()` makes it one query per request (the bundled Next docs:
 * 01-app/01-getting-started/14-metadata-and-og-images.md, "Memoizing data
 * requests"). It's keyed on the id alone, so it makes its own client.
 */
const getPublicListing = cache(async (id: string) => {
  const supabase = await createClient();
  return lookupListing(await loadPublicListing(supabase, id));
});

/**
 * The tab's title, and the preview Messenger and Facebook show for the link
 * (src/lib/listing-link-preview.ts). Public columns only: the crawler has
 * no account. Next puts this in the page's <head> for crawlers like
 * facebookexternalhit (its default htmlLimitedBots list), so no config.
 */
export async function generateMetadata({
  params,
}: ListingPageProps): Promise<Metadata> {
  const { id } = await params;
  const lookup = await getPublicListing(id);
  if (lookup.kind !== "found") {
    return { title: LISTING_PAGE_FALLBACK_TITLE };
  }
  return listingLinkPreview(lookup.listing);
}

export default async function ListingDetailPage({ params }: ListingPageProps) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Who's looking decides which version of the page they get.
  let role: Role | null = null;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    role = parseRole(profile?.role);
  }

  // Renters have their own page for it, in their dashboard (#291).
  if (role === "renter") {
    redirect(`/dashboard/renter/listings/${id}`);
  }

  // Landlords and admins read every column, contact info included. Anyone
  // else gets the guest's query, which names the public columns: the
  // database refuses `*` to guests (#338), and the contact box asks them to
  // sign up instead (#333).
  const seesContactInfo = role === "landlord" || role === "admin";
  const lookup: ListingLookup<
    ListingRowForView & Pick<Listing, "id" | "visibility">
  > = seesContactInfo
    ? lookupListing<Listing>(
        await supabase.from("listings").select("*").eq("id", id).maybeSingle(),
      )
    : await getPublicListing(id);

  // Deleted, unpublished or mistyped id in the URL: back to /listings with
  // a notice instead of a 404 page (#244, #94).
  if (lookup.kind === "missing") {
    redirect(MISSING_PUBLIC_LISTING_REDIRECT_PATH);
  }

  const backLink = (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5 text-xs font-medium">
        <Link
          href="/listings"
          className="text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          Listings
        </Link>
        {lookup.kind === "found" && (
          <>
            <span className="text-zinc-400 dark:text-zinc-600">/</span>
            <span className="truncate font-semibold text-purple-600 dark:text-purple-400">
              {lookup.listing.title}
            </span>
          </>
        )}
      </div>

      <div className="flex items-center justify-between pt-1">
        <Link
          href="/listings"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-600 transition-colors hover:text-zinc-900 sm:text-sm dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Listings
        </Link>
      </div>
    </div>
  );

  // The same frame for the listing and for the error: the top bar of
  // /listings (Log In / Sign Up, or My Dashboard / Log Out), then the page.
  const frame = (content: React.ReactNode) => (
    <div className="bg-background flex min-h-dvh flex-col">
      {/* Signed out (e.g. Back after logging out) → home page (#252). Only
          in the signed-in version: a guest's copy of the page can stay. */}
      {user && <SignedInOnly />}

      <PublicTopBar
        isAuthenticated={Boolean(user)}
        dashboardPath={role ? dashboardFor(role) : null}
      />

      <main
        id="public-content"
        tabIndex={-1}
        className="public-frame py-4 sm:py-6"
      >
        <div className="mx-auto max-w-[1050px] space-y-3">
          {backLink}
          {content}
        </div>
      </main>
    </div>
  );

  // The query failed: the listing may well be there, so don't say it isn't.
  if (lookup.kind === "failed") {
    console.error("Error fetching listing:", lookup.error);
    return frame(
      <div
        role="alert"
        className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
      >
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
        <p>{LISTING_LOAD_ERROR_MESSAGE}</p>
      </div>,
    );
  }

  const listing = lookup.listing;

  return frame(
    // Reusable Listing Detail View (#93)
    <div className="border-divider bg-surface rounded-xl border p-3 sm:p-4">
      <ListingDetailView
        listing={listingRowToFormValues(listing)}
        audience="renter"
        // Share (#334): this page's own link. Hidden on a landlord's own
        // draft or archived listing, which only they can open.
        shareButton={<ShareListingButton listing={listing} />}
        contactPrompt={
          seesContactInfo ? undefined : (
            <GuestContactPrompt listingId={id} listingTitle={listing.title} />
          )
        }
      />
    </div>,
  );
}
