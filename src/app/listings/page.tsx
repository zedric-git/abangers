import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { dashboardFor, parseRole } from "@/lib/auth/post-login";
import PublicListingsView from "@/components/PublicListingsView";
import PublicTopBar from "@/components/PublicTopBar";
import MissingListingNote from "@/components/MissingListingNote";
import { MISSING_LISTING_NOTICE } from "@/lib/listing-lookup";
import { loadBrowsableListings } from "@/lib/public-listings";
import type { ListingPreview } from "@/types/listing";

export const dynamic = "force-dynamic";

// The browser tab's title (#309: #300 dropped it).
export const metadata: Metadata = {
  title: "Browse Listings | Abangers",
  description:
    "Search boarding houses, bedspaces, and apartments for rent near universities and workplaces in Cebu.",
};

interface PublicListingsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PublicListingsPage({
  searchParams,
}: PublicListingsPageProps) {
  // PublicListingsView reads the search and filters from the URL itself
  // (#347), so only the notice is read here.
  const resolvedParams = await searchParams;
  // A missing listing's page sends the visitor here with ?notice= (#93).
  const showMissingListingNote =
    resolvedParams.notice === MISSING_LISTING_NOTICE;

  const supabase = await createClient();

  // Check if user is logged in to show a quick dashboard shortcut in the header
  // and to hide the favorite hearts from landlords and admins.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let dashboardPath: string | null = null;
  let userRole: string | null = null;

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const role = parseRole(profile?.role);
    // Renters browse in their dashboard's Find a Place, not here.
    if (role === "renter") {
      redirect("/dashboard/renter");
    }
    userRole = role;
    if (role) {
      dashboardPath = dashboardFor(role);
    }
  }

  // The available and almost-full listings, newest first, without the
  // landlords' contact details (src/lib/public-listings.ts)
  const { data: rows, error } = await loadBrowsableListings(supabase);

  const listings: ListingPreview[] = rows ?? [];

  return (
    <div className="public-browse-shell bg-background text-foreground flex min-h-dvh flex-col">
      {/* Logo, Home, and Log In / Sign Up or My Dashboard / Log Out (#86) */}
      <PublicTopBar
        isAuthenticated={Boolean(user)}
        dashboardPath={dashboardPath}
      />

      {/* Main Content: Natural document scrolling on mobile/short viewports, split-pane on tall desktop */}
      <main
        id="public-content"
        tabIndex={-1}
        className="public-frame flex min-h-0 flex-1 flex-col"
      >
        {/* After a missing listing's redirect: say why they landed here (#93) */}
        {showMissingListingNote && (
          <MissingListingNote className="mt-4 shrink-0" />
        )}

        <div className="flex min-h-0 w-full flex-1 flex-col">
          {/* Error state if database query fails (distinct from 0 listings) */}
          {error ? (
            <div className="border-divider-strong bg-surface mx-auto mt-8 grid max-w-lg justify-items-center gap-2.5 rounded-xl border border-dashed p-6 text-center">
              <AlertTriangle
                className="text-error-text size-7"
                aria-hidden="true"
              />
              <h2 className="text-lg font-[750]">
                Unable to load listings right now
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed">
                We ran into a temporary problem reaching the database. Please
                refresh the page or try again in a moment.
              </p>
              <div className="mt-2">
                <Link
                  href="/listings"
                  className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[41px] items-center gap-2 rounded-lg border px-[13px] text-[0.82rem] font-[710] transition-colors focus-visible:outline-2"
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Try Again
                </Link>
              </div>
            </div>
          ) : (
            <PublicListingsView
              listings={listings}
              userRole={userRole}
              variant="public"
            />
          )}
        </div>
      </main>

      <footer className="border-divider bg-surface text-muted-foreground shrink-0 border-t text-[0.8rem]">
        <div className="public-frame flex min-h-[54px] flex-wrap items-center justify-between gap-3 py-1.5 max-[639px]:min-h-12">
          <span>Abangers</span>
          <span>Boarding house listings in Cebu</span>
        </div>
      </footer>
    </div>
  );
}
