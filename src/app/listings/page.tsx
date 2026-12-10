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
            <div className="mx-auto mt-8 max-w-lg rounded-2xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-bold text-rose-950 dark:text-rose-100">
                Unable to load listings right now
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-rose-700 sm:text-sm dark:text-rose-300">
                We ran into a temporary problem reaching the database. Please
                refresh the page or try again in a moment.
              </p>
              <div className="mt-5">
                <Link
                  href="/listings"
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-rose-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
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
