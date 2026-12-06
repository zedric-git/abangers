import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { COMPARE_REDIRECT_PATH, getFavoritesToCompare } from "@/lib/favorites";
import {
  MIN_COMPARED_PLACES,
  comparePagePath,
  parseCompareParams,
} from "@/lib/validations/compare";
import CompareListingsView from "@/components/CompareListingsView";
import { Button } from "@/components/ui/button";

/**
 * Compare saved places (S3-15.1, #335): 2 to 4 of the renter's favorites
 * side by side, picked on Favorites, with the best match for what the
 * renter says matters (S3-15.2, #336). Everything about the comparison is
 * in the URL (src/lib/validations/compare.ts); this page reads it and loads
 * the places and the renter's gender, and CompareListingsView does the rest
 * in the browser.
 *
 * The renter guard (src/proxy.ts) and the layout's SignedInOnly cover it,
 * like every page under /dashboard/renter.
 */
export default async function CompareFavoritesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = parseCompareParams(await searchParams);

  // A bad link: back to Favorites with a note, never a 404 (#244).
  if (params.ids.length < MIN_COMPARED_PLACES) {
    redirect(COMPARE_REDIRECT_PATH);
  }

  const supabase = await createClient();
  const result = await getFavoritesToCompare(supabase, params.ids);

  // The same error and Retry as Favorites.
  if (!result.ok) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Compare places
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Your saved places side by side.
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-8 text-center dark:border-rose-900/50 dark:bg-rose-950/20">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-rose-950 dark:text-rose-100">
            Unable to load favorites
          </h2>
          <p className="text-muted-foreground mx-auto mt-1.5 max-w-sm text-sm">
            {result.error}
          </p>
          <div className="mt-6">
            <Button
              asChild
              variant="outline"
              className="border-rose-300 dark:border-rose-800"
            >
              <Link href={comparePagePath(params)}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Retry
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Too few of the picked places are still favorites the renter can see
  // (removed in another tab, or archived): back to Favorites with a note.
  if (result.listings.length < MIN_COMPARED_PLACES) {
    redirect(COMPARE_REDIRECT_PATH);
  }

  return (
    <CompareListingsView
      listings={result.listings}
      initialParams={params}
      droppedCount={result.missingIds.length}
      renterGender={result.renterGender}
    />
  );
}
