"use client";

import { useId, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Building2,
  Check,
  GitCompare,
  Heart,
  MapPin,
  MessageCircle,
  RotateCcw,
  Search,
  SearchX,
  Trash2,
  X,
} from "lucide-react";
import type { ListingPreview } from "@/types/listing";
import { createClient } from "@/lib/supabase/client";
import {
  FAVORITE_REMOVE_ERROR_MESSAGE,
  FAVORITE_SAVE_ERROR_MESSAGE,
  addFavorite,
  removeFavorite,
  type FavoritedListingItem,
} from "@/lib/favorites";
import { listingStatusView } from "@/lib/listing-status-view";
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
 * Matches prototypes/renter/favorites.css & favorites.js while preserving all
 * real Supabase removal, error rollback, unavailable-listing, and compare flows.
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

  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [lastRemoved, setLastRemoved] = useState<{
    listingId: string;
    title: string;
  } | null>(null);
  const [undoing, setUndoing] = useState(false);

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

  const handleRemove = async (listingId: string, title?: string) => {
    setRemoveError(null);
    hideCard(listingId);
    const result = await removeFavorite(supabase, listingId);
    if (result.ok) {
      if (title) {
        setLastRemoved({ listingId, title });
      }
      router.refresh();
      return;
    }
    showCardAgain(listingId);
    setRemoveError(result.error ?? FAVORITE_REMOVE_ERROR_MESSAGE);
  };

  const handleUndoRemove = async () => {
    if (!lastRemoved || undoing) return;
    const target = lastRemoved;
    setUndoing(true);
    setRemoveError(null);
    const result = await addFavorite(supabase, target.listingId);
    setUndoing(false);
    if (result.ok) {
      showCardAgain(target.listingId);
      setLastRemoved(null);
      router.refresh();
      return;
    }
    setRemoveError(result.error ?? FAVORITE_SAVE_ERROR_MESSAGE);
  };

  const visibleItems = rawItems.filter((item) => {
    const id = item.available ? item.listing.id : item.listingId;
    return !removedIds.has(id);
  });

  const term = searchQuery.trim().toLowerCase();
  const filteredItems = visibleItems.filter((item) => {
    if (!term) return true;
    if (!item.available) {
      return "no longer available".includes(term) || "archived".includes(term);
    }
    const { listing } = item;
    return (
      listing.title.toLowerCase().includes(term) ||
      (listing.city && listing.city.toLowerCase().includes(term)) ||
      listing.address.toLowerCase().includes(term) ||
      (listing.property_type &&
        listing.property_type.toLowerCase().includes(term))
    );
  });

  // Picking places to compare (S3-15.1, #335).
  const [isPicking, setIsPicking] = useState(false);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [showPickLimit, setShowPickLimit] = useState(false);
  const compareHintId = useId();

  const comparableListings = visibleItems.flatMap((item) =>
    item.available ? [item.listing] : [],
  );
  const comparableIds = comparableListings.map((listing) => listing.id);
  const canCompare = comparableIds.length >= MIN_COMPARED_PLACES;
  const picks = pickedIds.filter((id) => comparableIds.includes(id));
  const pickedListings = picks
    .map((id) => comparableListings.find((l) => l.id === id))
    .filter((l): l is ListingPreview => Boolean(l));

  const startPicking = () => {
    setIsPicking(true);
    setShowPickLimit(false);
    setPickedIds([]);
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

  return (
    <div className="w-full">
      <h1 className="sr-only">Saved Favorites</h1>

      {visibleItems.length > 0 && (
        <>
          <div className="mb-[19px] flex flex-wrap items-center gap-x-[15px] gap-y-2.5">
            <div className="relative min-w-0 flex-[1_1_min(100%,215px)] sm:max-w-[370px]">
              <Search
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search saved places"
                placeholder="Search by name, city, or address"
                className="border-divider bg-surface text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-10 w-full rounded-lg border pr-9 pl-9 text-sm focus-visible:outline-2"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              {isPicking ? (
                <button
                  type="button"
                  onClick={stopPicking}
                  className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2"
                >
                  <X className="size-4" aria-hidden="true" />
                  Cancel comparison
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startPicking}
                  disabled={!canCompare}
                  aria-describedby={canCompare ? undefined : compareHintId}
                  className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring disabled:hover:border-divider disabled:hover:bg-surface inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <GitCompare className="size-4" aria-hidden="true" />
                  Compare
                </button>
              )}

              <Link
                href={FIND_A_PLACE_PATH}
                className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3.5 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2"
              >
                <Search className="size-4" aria-hidden="true" />
                Find more places
              </Link>
            </div>
          </div>

          {!canCompare && (
            <p
              id={compareHintId}
              className="text-muted-foreground mb-3 text-[0.82rem]"
            >
              Save at least two places to compare.
            </p>
          )}
        </>
      )}

      {lastRemoved && (
        <div
          role="status"
          className="border-divider bg-accent text-accent-foreground mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm"
        >
          <p className="min-w-0 flex-1 wrap-anywhere">
            Removed <strong className="font-bold">{lastRemoved.title}</strong>{" "}
            from Favorites.
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={undoing}
              onClick={handleUndoRemove}
              className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition-colors focus-visible:outline-2 disabled:opacity-60 pointer-coarse:min-h-11"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              {undoing ? "Restoring..." : "Undo"}
            </button>
            <button
              type="button"
              onClick={() => setLastRemoved(null)}
              aria-label="Dismiss notification"
              className="hover:bg-surface focus-visible:outline-ring inline-grid size-8 cursor-pointer place-items-center rounded-lg transition-colors focus-visible:outline-2 pointer-coarse:size-11"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {removeError && (
        <div
          role="alert"
          className="border-divider bg-error-bg text-error-text mb-4 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm"
        >
          <AlertCircle className="size-4 shrink-0" />
          <p>{removeError}</p>
        </div>
      )}

      {visibleItems.length === 0 ? (
        <div className="border-divider bg-surface grid justify-items-center gap-2 rounded-xl border px-6 py-12 text-center">
          <Heart className="text-accent-foreground size-7" aria-hidden="true" />
          <h2 className="text-base font-bold">No saved places yet</h2>
          <p className="text-muted-foreground max-w-sm text-sm">
            Tap the heart on a listing to keep it here.
          </p>
          <Link
            href={FIND_A_PLACE_PATH}
            className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-[0.82rem] font-[710] transition-colors"
          >
            <Search className="size-4" aria-hidden="true" />
            Find more places
          </Link>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="border-divider bg-surface grid justify-items-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center">
          <SearchX
            className="text-accent-foreground size-7"
            aria-hidden="true"
          />
          <h2 className="text-base font-bold">No matching saved places</h2>
          <p className="text-muted-foreground text-sm">
            Try another name, city, or address.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle mt-1 inline-flex min-h-9 cursor-pointer items-center rounded-lg border px-3 text-[0.82rem] font-[710] transition-colors"
          >
            Clear search
          </button>
        </div>
      ) : (
        <>
          <h2
            aria-live="polite"
            className="mb-3 text-[0.94rem] font-bold tracking-tight"
          >
            {filteredItems.length}
            {term ? ` of ${visibleItems.length}` : ""} saved{" "}
            {visibleItems.length === 1 ? "place" : "places"}
          </h2>

          <div className="grid grid-cols-1 gap-4 max-[720px]:gap-3 min-[511px]:grid-cols-2 min-[1151px]:grid-cols-3">
            {filteredItems.map((item) => {
              if (!item.available) {
                return (
                  <article
                    key={item.listingId}
                    className="border-divider bg-surface flex flex-col justify-between gap-4 rounded-xl border border-dashed p-4"
                  >
                    <div className="space-y-2">
                      <span className="bg-subtle text-muted-foreground inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-xs font-semibold">
                        <Archive className="size-3.5" aria-hidden="true" />
                        No longer available
                      </span>
                      <h3 className="text-base font-bold">
                        Listing no longer available
                      </h3>
                      <p className="text-muted-foreground text-xs">
                        This place was archived or removed by the landlord and
                        is no longer viewable.
                      </p>
                    </div>
                    <div className="border-divider border-t pt-3">
                      {isPicking && (
                        <p className="text-muted-foreground mb-2 text-xs">
                          Can&apos;t be compared
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemove(item.listingId)}
                        className="text-error-text hover:bg-error-bg inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-[710] transition-colors"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </article>
                );
              }

              const { listing } = item;
              const listingPage = `/dashboard/renter/listings/${listing.id}?from=favorites`;
              const coverPhoto =
                listing.cover_image || listing.images?.[0] || "";
              const statusView = listingStatusView(
                listing.available_rooms <= 0
                  ? "fully_occupied"
                  : listing.availability_status,
              );
              const isFull = statusView.group === "occupied";
              const isLastRoom =
                listing.available_rooms === 1 ||
                statusView.status === "almost_full";
              const availabilityText = isFull
                ? "Fully occupied"
                : listing.available_rooms === 1
                  ? "1 room left"
                  : `${listing.available_rooms} rooms available`;
              const selected = isPicking && picks.includes(listing.id);
              const locationText = [listing.address, listing.city]
                .filter(Boolean)
                .join(", ");
              const typeText = [listing.property_type, listing.occupancy_type]
                .filter(Boolean)
                .join(" · ");

              return (
                <article
                  key={listing.id}
                  className={`bg-surface relative flex min-w-0 flex-col overflow-hidden rounded-xl border transition-[border-color,box-shadow] ${
                    selected
                      ? "border-ring shadow-[inset_0_0_0_1px_var(--focus)]"
                      : "border-divider"
                  }`}
                >
                  {/* Photo (2:1 aspect ratio) */}
                  <div className="bg-subtle relative aspect-[2/1] w-full overflow-hidden">
                    {isPicking ? (
                      coverPhoto ? (
                        <Image
                          src={coverPhoto}
                          alt=""
                          fill
                          sizes="(min-width: 1151px) 33vw, (min-width: 511px) 50vw, 100vw"
                          className="object-cover"
                        />
                      ) : (
                        <div className="text-accent-foreground grid size-full place-items-center">
                          <Building2 className="size-9" strokeWidth={1.5} />
                        </div>
                      )
                    ) : (
                      <Link
                        href={listingPage}
                        tabIndex={-1}
                        aria-hidden="true"
                        className="relative block size-full"
                      >
                        {coverPhoto ? (
                          <Image
                            src={coverPhoto}
                            alt=""
                            fill
                            sizes="(min-width: 1151px) 33vw, (min-width: 511px) 50vw, 100vw"
                            className="object-cover"
                          />
                        ) : (
                          <div className="text-accent-foreground grid size-full place-items-center">
                            <Building2 className="size-9" strokeWidth={1.5} />
                          </div>
                        )}
                      </Link>
                    )}

                    {!isPicking && (
                      <button
                        type="button"
                        onClick={() => handleRemove(listing.id, listing.title)}
                        aria-label={`Remove ${listing.title} from Favorites`}
                        aria-pressed="true"
                        title="Remove from Favorites"
                        className="border-divider bg-surface text-error-text hover:bg-error-bg focus-visible:outline-ring absolute top-[9px] right-[9px] z-10 grid size-[38px] cursor-pointer place-items-center rounded-lg border shadow-xs transition-colors focus-visible:outline-2 pointer-coarse:size-11"
                      >
                        <Heart
                          className="size-4 fill-current"
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>

                  {/* Clean 4-block Card Body */}
                  <div className="grid flex-1 content-start gap-2.5 p-3.5">
                    <div>
                      <h3 className="text-[1.09rem] leading-[1.3] font-bold wrap-anywhere">
                        {isPicking ? (
                          listing.title
                        ) : (
                          <Link
                            href={listingPage}
                            className="hover:text-accent-foreground hover:underline"
                          >
                            {listing.title}
                          </Link>
                        )}
                      </h3>
                      {locationText && (
                        <p className="text-muted-foreground mt-[3px] flex items-start gap-1 text-[0.8rem]">
                          <MapPin
                            className="text-accent-foreground mt-0.5 size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="min-w-0 wrap-anywhere">
                            {locationText}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                      <p className="tabular-nums">
                        <strong className="text-[1.32rem] font-bold tracking-[-0.025em]">
                          ₱{listing.monthly_rent.toLocaleString("en-PH")}
                        </strong>{" "}
                        <span className="text-muted-foreground text-[0.8rem]">
                          / month
                        </span>
                      </p>
                      <span
                        className={`inline-flex rounded-[5px] px-[7px] py-1 text-[0.72rem] font-[710] tabular-nums ${
                          isFull
                            ? "bg-error-bg text-error-text"
                            : isLastRoom
                              ? "bg-warn-bg text-warn"
                              : "bg-good-bg text-good"
                        }`}
                      >
                        {availabilityText}
                      </span>
                    </div>

                    {typeText && (
                      <p className="text-muted-foreground text-[0.8rem]">
                        {typeText}
                      </p>
                    )}

                    {!isPicking && (
                      <div className="border-divider flex flex-wrap items-center gap-x-1 gap-y-[5px] border-t pt-2.5">
                        <Link
                          href={listingPage}
                          className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[34px] items-center rounded-lg border px-2.5 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 pointer-coarse:min-h-11"
                        >
                          View details
                        </Link>
                        <Link
                          href={`/dashboard/renter/messages?listing=${listing.id}`}
                          className="text-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-[34px] items-center gap-[5px] rounded-lg px-2.5 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2 pointer-coarse:min-h-11"
                        >
                          <MessageCircle
                            className="text-accent-foreground size-[15px]"
                            aria-hidden="true"
                          />
                          Message
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* Full-card selection overlay in Compare mode */}
                  {isPicking && (
                    <button
                      type="button"
                      onClick={() => togglePick(listing.id)}
                      aria-pressed={selected}
                      aria-label={`Compare ${listing.title}`}
                      className="focus-visible:outline-ring absolute inset-0 z-10 w-full cursor-pointer rounded-[inherit] bg-transparent hover:shadow-[inset_0_0_0_1px_var(--focus)] focus-visible:outline-2 focus-visible:-outline-offset-[3px]"
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute top-[9px] right-[9px] grid size-[30px] place-items-center rounded-full border shadow-[0_2px_8px_#1d14252e] ${
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-ring bg-surface text-accent-foreground"
                        }`}
                      >
                        {selected && <Check className="size-4" />}
                      </span>
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Sticky Compare Selection Tray */}
      {isPicking && (
        <section
          aria-label="Compare selection"
          className="border-ring bg-surface sticky bottom-2.5 z-20 mt-4 flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 rounded-xl border px-3.5 py-3 shadow-[0_5px_18px_#24192e24]"
        >
          <div className="min-w-[138px] flex-1">
            <strong aria-live="polite" className="block text-sm">
              {picks.length} of {MAX_COMPARED_PLACES} selected
            </strong>
            <p
              className={`mt-0.5 text-[0.8rem] ${
                showPickLimit
                  ? "text-error-text font-semibold"
                  : "text-muted-foreground"
              }`}
            >
              {showPickLimit
                ? `You can compare up to ${MAX_COMPARED_PLACES} places.`
                : picks.length < MIN_COMPARED_PLACES
                  ? "Pick at least two cards."
                  : pickedListings.map((l) => l.title).join(" · ")}
            </p>
          </div>
          {picks.length >= MIN_COMPARED_PLACES ? (
            <Link
              href={comparePagePath({ ids: picks })}
              className="border-primary-border bg-primary text-primary-foreground hover:border-primary-border-hover hover:bg-primary-hover focus-visible:outline-ring inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2"
            >
              Compare places
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              disabled
              className="border-primary-border bg-primary text-primary-foreground inline-flex min-h-10 shrink-0 cursor-not-allowed items-center gap-2 rounded-lg border px-3.5 text-[0.82rem] font-[710] opacity-55"
            >
              Compare places
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          )}
        </section>
      )}
    </div>
  );
}
