"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Columns3,
  Heart,
  Search,
  X,
  Trash2,
  Eye,
  MessageSquare,
  CalendarCheck,
} from "lucide-react";
import type { ListingPreview } from "@/types/listing";
import PublicListingCard from "@/components/PublicListingCard";
import FavoriteButton from "@/components/FavoriteButton";
import ShareListingButton from "@/components/ShareListingButton";
import { createClient } from "@/lib/supabase/client";
import {
  FAVORITE_REMOVE_ERROR_MESSAGE,
  removeFavorite,
  type FavoritedListingItem,
} from "@/lib/favorites";
import {
  MAX_COMPARED_PLACES,
  MIN_COMPARED_PLACES,
  comparePagePath,
} from "@/lib/validations/compare";

// Find a Place: renters browse in their dashboard, not /listings (#309).
const FIND_A_PLACE_PATH = "/dashboard/renter";

interface RenterFavoritesListProps {
  initialListings?: ListingPreview[];
  initialItems?: FavoritedListingItem[];
}

/**
 * Interactive list view for a renter's saved favorites (S2-09.1 #98, S2-09.2 #99).
 *
 * Implements the prototype layout and visual hierarchy from .Abangers UI:
 * - Breadcrumb 'Renter / Favorites' and 'Saved Favorites' title with pill badge
 * - 'Find More Places' action button leading to Find a Place
 * - In-place search filter for quickly finding saved boarding houses
 * - Responsive grid of saved listing cards with occupied status warning (#99)
 * - Smooth instant removal when unfavorited without full page reload (#98),
 *   and the card back with an error if the removal failed (#309)
 * - Informative empty state with 'Start Browsing Places' call-to-action
 * - Compare (S3-15.1, #335): pick 2 to 4 saved places, and the bar at the
 *   bottom opens them side by side on the compare page
 */
export default function RenterFavoritesList({
  initialListings,
  initialItems,
}: RenterFavoritesListProps) {
  const router = useRouter();
  const supabase = createClient();
  const [searchQuery, setSearchQuery] = useState("");

  const rawItems: FavoritedListingItem[] =
    initialItems ??
    (initialListings ?? []).map((listing) => ({
      available: true as const,
      listing,
    }));

  // The cards the renter took off the list. A card goes as soon as its
  // heart or Remove is clicked, and comes back, in the same place, if the
  // database didn't remove it (#309). The page's own list then follows
  // the server again (router.refresh() after each removal).
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [removeError, setRemoveError] = useState<string | null>(null);

  const hideCard = (listingId: string) => {
    setRemovedIds((prev) => new Set(prev).add(listingId));
  };

  const showCardAgain = (listingId: string) => {
    setRemovedIds((prev) => {
      const next = new Set(prev);
      next.delete(listingId);
      return next;
    });
  };

  // The heart (FavoriteButton) calls this with false as soon as it's
  // clicked, and with true if the database said no. Its own error message
  // goes with the card, so the list shows it instead.
  const handleToggle = (listingId: string, favorited: boolean) => {
    if (favorited) {
      showCardAgain(listingId);
      setRemoveError(FAVORITE_REMOVE_ERROR_MESSAGE);
    } else {
      setRemoveError(null);
      hideCard(listingId);
    }
  };

  // The Remove button. supabase-js returns errors instead of throwing, so
  // check the result: it used to be ignored, and a failed removal still
  // looked removed (#309).
  const handleRemove = async (listingId: string) => {
    setRemoveError(null);
    hideCard(listingId);
    const result = await removeFavorite(supabase, listingId);
    if (result.ok) {
      router.refresh();
      return;
    }
    showCardAgain(listingId);
    setRemoveError(result.error ?? FAVORITE_REMOVE_ERROR_MESSAGE);
  };

  const visibleItems = rawItems.filter((item) => {
    const id = item.available ? item.listing.id : item.listingId;
    return !removedIds.has(id);
  });

  const filteredItems = visibleItems.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (!item.available) {
      return "no longer available".includes(q) || "archived".includes(q);
    }
    const { listing } = item;
    return (
      listing.title.toLowerCase().includes(q) ||
      (listing.city && listing.city.toLowerCase().includes(q)) ||
      listing.address.toLowerCase().includes(q) ||
      (listing.property_type && listing.property_type.toLowerCase().includes(q))
    );
  });

  const countBadgeLabel =
    visibleItems.length === 1 ? "1 Saved" : `${visibleItems.length} Saved`;

  // Picking places to compare (S3-15.1, #335). Only favorites the renter
  // can still see can be picked: one that's no longer available (#278)
  // has nothing to compare.
  const [isPicking, setIsPicking] = useState(false);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  // Shown after a try to pick one more than the compare page takes.
  const [showPickLimit, setShowPickLimit] = useState(false);
  const compareHintId = useId();

  const comparableIds = visibleItems.flatMap((item) =>
    item.available ? [item.listing.id] : [],
  );
  const canCompare = comparableIds.length >= MIN_COMPARED_PLACES;
  // The picks still on the list, in the order picked: a card removed
  // while picking drops out.
  const picks = pickedIds.filter((id) => comparableIds.includes(id));

  const startPicking = () => {
    setIsPicking(true);
    setShowPickLimit(false);
    // With 2 to 4 favorites, all of them start ticked; with more, the
    // renter picks.
    setPickedIds(
      comparableIds.length <= MAX_COMPARED_PLACES ? comparableIds : [],
    );
  };

  const stopPicking = () => {
    setIsPicking(false);
    setPickedIds([]);
    setShowPickLimit(false);
  };

  const togglePick = (listingId: string) => {
    if (picks.includes(listingId)) {
      setPickedIds(picks.filter((id) => id !== listingId));
      setShowPickLimit(false);
    } else if (picks.length >= MAX_COMPARED_PLACES) {
      setShowPickLimit(true);
    } else {
      setPickedIds([...picks, listingId]);
      setShowPickLimit(false);
    }
  };

  const pickBarMessage = showPickLimit
    ? `You can compare up to ${MAX_COMPARED_PLACES} places.`
    : picks.length < MIN_COMPARED_PLACES
      ? `Pick at least ${MIN_COMPARED_PLACES} places to compare.`
      : `Pick up to ${MAX_COMPARED_PLACES}.`;

  return (
    <div className="w-full space-y-6">
      {/* Header matching .Abangers UI prototype */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <span className="text-zinc-400 dark:text-zinc-500">Renter</span>
            <span className="text-zinc-400 dark:text-zinc-500">/</span>
            <span className="font-semibold text-purple-600 dark:text-purple-400">
              Favorites
            </span>
          </div>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              Saved Favorites
            </h1>
            <span className="inline-flex items-center rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-bold text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
              {countBadgeLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <div className="flex items-center gap-2">
            {/* Compare (S3-15.1, #335): starts picking, or stops it */}
            {isPicking ? (
              <button
                type="button"
                onClick={stopPicking}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 shadow-2xs transition-colors hover:border-purple-300 hover:text-purple-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:border-purple-600"
              >
                <X className="h-4 w-4" />
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={startPicking}
                disabled={!canCompare}
                aria-describedby={canCompare ? undefined : compareHintId}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 shadow-2xs transition-colors hover:border-purple-300 hover:text-purple-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-zinc-200 disabled:hover:text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:border-purple-600"
              >
                <Columns3 className="h-4 w-4" />
                Compare
              </button>
            )}

            <Link
              href={FIND_A_PLACE_PATH}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-purple-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-purple-700"
            >
              <Search className="h-4 w-4" />
              Find More Places
            </Link>
          </div>
          {!canCompare && (
            <p
              id={compareHintId}
              className="text-[11px] text-zinc-500 dark:text-zinc-400"
            >
              Save at least {MIN_COMPARED_PLACES} places to compare.
            </p>
          )}
        </div>
      </div>

      {/* A removal the database refused: the card is back, and this says why */}
      {removeError && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <p>{removeError}</p>
        </div>
      )}

      {/* In-place search filter (from .Abangers UI) */}
      {visibleItems.length > 0 && (
        <div className="relative">
          <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved places by name, city, or address..."
            className="h-10 w-full rounded-2xl border border-zinc-200 bg-white pr-9 pl-10 text-xs shadow-2xs focus:border-purple-600 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear filter"
              className="absolute top-1/2 right-3 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Favorites Content: Empty State vs Filtered Empty vs Grid */}
      {visibleItems.length === 0 ? (
        <div className="rounded-3xl border border-zinc-200 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500 dark:bg-rose-950/50">
            <Heart className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-bold text-zinc-900 dark:text-zinc-100">
            No saved favorites yet
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
            Click the heart icon on any property in Find a Place to bookmark it
            for later.
          </p>
          <div className="mt-5">
            <Link
              href={FIND_A_PLACE_PATH}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-purple-600 px-5 text-xs font-semibold text-white shadow-xs hover:bg-purple-700"
            >
              <Search className="h-4 w-4" />
              Start Browsing Places
            </Link>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-200 p-8 text-center dark:border-zinc-800">
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
            No saved places match &ldquo;{searchQuery}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="mt-3 text-xs font-semibold text-purple-600 hover:underline dark:text-purple-400"
          >
            Clear filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item) => {
            if (!item.available) {
              return (
                <div
                  key={item.listingId}
                  className="flex min-h-[320px] flex-col justify-between rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/80 p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/40"
                >
                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-200 px-2.5 py-1 text-[11px] font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      <Archive className="h-3 w-3" />
                      No longer available
                    </span>
                    <div className="pt-2">
                      <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        Listing no longer available
                      </h3>
                      <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                        This place was archived or removed by the landlord and
                        is no longer viewable.
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-zinc-200/60 pt-4 dark:border-zinc-800/60">
                    {isPicking && (
                      <p className="mb-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                        Can&apos;t be compared
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemove(item.listingId)}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-rose-500 transition-colors hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            }

            const { listing } = item;
            // The renter's own listing page, which leads back here (#309)
            const listingPage = `/dashboard/renter/listings/${listing.id}?from=favorites`;
            return (
              <PublicListingCard
                key={listing.id}
                listing={listing}
                href={listingPage}
                flagOccupied
                action={
                  <div className="flex items-center gap-1.5">
                    {/* Share (#334): /listings/<id>, which anyone can open */}
                    <ShareListingButton listing={listing} variant="card" />
                    <FavoriteButton
                      listingId={listing.id}
                      initialFavorited={true}
                      userRole="renter"
                      onToggle={(favorited) =>
                        handleToggle(listing.id, favorited)
                      }
                    />
                  </div>
                }
                footer={
                  <div className="space-y-2.5">
                    {/* Picking places to compare (#335) */}
                    {isPicking && (
                      <label
                        className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          picks.includes(listing.id)
                            ? "border-purple-300 bg-purple-50 text-purple-800 dark:border-purple-700 dark:bg-purple-950/40 dark:text-purple-200"
                            : "border-zinc-200 text-zinc-700 hover:border-purple-300 dark:border-zinc-700 dark:text-zinc-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={picks.includes(listing.id)}
                          onChange={() => togglePick(listing.id)}
                          aria-label={`Compare ${listing.title}`}
                          className="h-4 w-4 cursor-pointer accent-purple-600"
                        />
                        Compare
                      </label>
                    )}

                    {/* Row 1: Remove on left, View & Inquire on right */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleRemove(listing.id)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-rose-500 transition-colors hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <Link
                          href={listingPage}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 shadow-2xs transition-colors hover:border-purple-300 hover:text-purple-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:border-purple-600"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>View</span>
                        </Link>
                        <Link
                          href={`/dashboard/renter/messages?listing=${listing.id}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 shadow-2xs transition-colors hover:border-purple-300 hover:text-purple-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:border-purple-600"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Inquire</span>
                        </Link>
                      </div>
                    </div>

                    {/* Row 2: Schedule Visit full-width button */}
                    <Link
                      href="/dashboard/renter/visits"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-purple-600 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-purple-700 active:bg-purple-800"
                    >
                      <CalendarCheck className="h-3.5 w-3.5" />
                      <span>Schedule Visit</span>
                    </Link>
                  </div>
                }
              />
            );
          })}
        </div>
      )}

      {/* The compare bar (#335): sticks to the bottom while picking */}
      {isPicking && (
        <div className="sticky bottom-3 z-30">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur-sm dark:border-purple-900/60 dark:bg-zinc-900/95">
            <div role="status" className="min-w-0">
              <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {picks.length} picked
              </p>
              <p
                className={`text-[11px] ${
                  showPickLimit
                    ? "font-semibold text-rose-600 dark:text-rose-400"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                {pickBarMessage}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={stopPicking}
                className="inline-flex h-9 cursor-pointer items-center rounded-xl px-3 text-xs font-semibold text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              {picks.length >= MIN_COMPARED_PLACES ? (
                <Link
                  href={comparePagePath({ ids: picks })}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-purple-600 px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-purple-700"
                >
                  Compare
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex h-9 cursor-not-allowed items-center gap-1.5 rounded-xl bg-purple-600 px-4 text-xs font-semibold text-white opacity-50"
                >
                  Compare
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
