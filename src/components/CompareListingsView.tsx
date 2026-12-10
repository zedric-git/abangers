"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Ban,
  Building2,
  Check,
  Loader2,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { ListingPreview } from "@/types/listing";
import {
  FEATURE_CATEGORIES,
  HOUSE_RULES_OPTIONS,
} from "@/lib/listing-features";
import {
  matchesListingFeatures,
  matchesListingHouseRules,
} from "@/lib/filter-listings";
import {
  missSummary,
  rankComparedListings,
  type RankedPlace,
} from "@/lib/compare-listings";
import {
  COMPARE_PRIORITIES,
  compareSearchParams,
  parseBudget,
  parseCompareSearchParams,
  type ComparePriority,
} from "@/lib/validations/compare";
import {
  distanceKm,
  formatDistance,
  listingCoordinates,
  type SearchCenter,
} from "@/lib/geo";
import {
  RENTAL_PLACE_SEARCH,
  searchPlaces,
  type PlaceResult,
} from "@/lib/nominatim";
import { listingStatusView } from "@/lib/listing-status-view";

const FAVORITES_PATH = "/dashboard/renter/favorites";

function listingPagePath(listingId: string): string {
  return `/dashboard/renter/listings/${listingId}?from=favorites`;
}

function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString("en-PH")}`;
}

function listingPhoto(listing: ListingPreview): string {
  return listing.cover_image || listing.images?.[0] || "";
}

function availabilityPill(listing: ListingPreview, onSurface = false) {
  const statusView = listingStatusView(
    listing.available_rooms <= 0
      ? "fully_occupied"
      : listing.availability_status,
  );
  const isFull = statusView.group === "occupied";
  const isLastRoom =
    listing.available_rooms === 1 || statusView.status === "almost_full";
  const text = isFull
    ? "Fully occupied"
    : listing.available_rooms === 1
      ? "1 room left"
      : `${listing.available_rooms} rooms available`;

  const colorClass = onSurface
    ? "bg-surface text-foreground"
    : isFull
      ? "bg-error-bg text-error-text"
      : isLastRoom
        ? "bg-warn-bg text-warn"
        : "bg-good-bg text-good";

  return (
    <span
      className={`inline-flex rounded-[5px] px-[7px] py-1 text-[0.72rem] font-[710] whitespace-nowrap tabular-nums ${colorClass}`}
    >
      {text}
    </span>
  );
}

const PRIORITY_LABELS: Record<ComparePriority, string> = {
  balanced: "Balanced",
  price: "Price",
  distance: "Distance",
  features: "Features",
};

interface CompareListingsViewProps {
  listings: ListingPreview[];
  droppedCount: number;
  renterGender: string | null;
}

/**
 * Compare saved places (S3-15.1 #335, S3-15.2 #336).
 * Matches prototypes/renter/favorites.css & favorites.js while keeping real
 * URL synchronization, Nominatim place lookup, and rankComparedListings logic.
 */
export default function CompareListingsView({
  listings,
  droppedCount,
  renterGender,
}: CompareListingsViewProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [initialParams] = useState(() =>
    parseCompareSearchParams(searchParams),
  );

  const [budgetText, setBudgetText] = useState(
    initialParams.max_rent !== undefined ? String(initialParams.max_rent) : "",
  );
  const maxRent = parseBudget(budgetText);

  const [mustHaveFeatures, setMustHaveFeatures] = useState<string[]>(
    initialParams.features,
  );
  const [mustHaveRules, setMustHaveRules] = useState<string[]>(
    initialParams.rules,
  );

  const [center, setCenter] = useState<SearchCenter | null>(() =>
    initialParams.lat !== undefined && initialParams.lng !== undefined
      ? {
          lat: initialParams.lat,
          lng: initialParams.lng,
          label: initialParams.near ?? null,
        }
      : null,
  );

  const [priority, setPriority] = useState<ComparePriority>(
    initialParams.priority,
  );
  const [resetKey, setResetKey] = useState(0);
  const [onlyDifferences, setOnlyDifferences] = useState(false);

  const changeCenter = (next: SearchCenter | null) => {
    setCenter(next);
    if (!next) {
      setPriority((current) => (current === "distance" ? "balanced" : current));
    }
  };

  const resetPreferences = () => {
    setBudgetText("");
    setMustHaveFeatures([]);
    setMustHaveRules([]);
    setCenter(null);
    setPriority("balanced");
    setResetKey((k) => k + 1);
  };

  const idsKey = listings.map((listing) => listing.id).join(",");

  useEffect(() => {
    const params = compareSearchParams({
      ids: idsKey.split(","),
      priority,
      max_rent: maxRent,
      features: mustHaveFeatures,
      rules: mustHaveRules,
      ...(center && {
        lat: center.lat,
        lng: center.lng,
        near: center.label ?? undefined,
      }),
    });
    const url = `${pathname}?${params.toString()}`;

    const timeout = window.setTimeout(() => {
      if (`${window.location.pathname}${window.location.search}` === url) {
        return;
      }
      window.history.replaceState(null, "", url);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [
    pathname,
    idsKey,
    priority,
    maxRent,
    mustHaveFeatures,
    mustHaveRules,
    center,
  ]);

  const bestMatch = useMemo(
    () =>
      rankComparedListings(listings, {
        maxRent,
        features: mustHaveFeatures,
        rules: mustHaveRules,
        center,
        priority,
        renterGender,
      }),
    [
      listings,
      maxRent,
      mustHaveFeatures,
      mustHaveRules,
      center,
      priority,
      renterGender,
    ],
  );

  const orderedPlaces = bestMatch.ranked;
  const mustHaveCount = mustHaveFeatures.length + mustHaveRules.length;
  const hasAnyPreference =
    Boolean(budgetText) ||
    Boolean(center) ||
    priority !== "balanced" ||
    mustHaveCount > 0;

  const toggle = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    item: string,
  ) => {
    setter((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item],
    );
  };

  const rows = useMemo(() => {
    type FactRow = {
      id: string;
      label: string;
      mustHave?: boolean;
      raw: (place: RankedPlace) => string;
      render: (place: RankedPlace) => React.ReactNode;
    };

    const renderMark = (has: boolean) =>
      has ? (
        <span className="inline-flex items-center">
          <Check
            aria-hidden="true"
            className="text-good size-4 stroke-[2.75]"
          />
          <span className="sr-only">Yes</span>
        </span>
      ) : (
        <span className="inline-flex items-center">
          <X
            aria-hidden="true"
            className="text-error-text size-4 stroke-[2.75]"
          />
          <span className="sr-only">No</span>
        </span>
      );

    const mustHaveRows: FactRow[] = [
      ...mustHaveFeatures.map((feature) => ({
        id: `must-feature:${feature}`,
        label: feature,
        mustHave: true,
        raw: ({ listing }: RankedPlace) =>
          matchesListingFeatures(listing, [feature]) ? "yes" : "no",
        render: ({ listing }: RankedPlace) =>
          renderMark(matchesListingFeatures(listing, [feature])),
      })),
      ...mustHaveRules.map((rule) => ({
        id: `must-rule:${rule}`,
        label: rule,
        mustHave: true,
        raw: ({ listing }: RankedPlace) =>
          matchesListingHouseRules(listing, [rule]) ? "yes" : "no",
        render: ({ listing }: RankedPlace) =>
          renderMark(matchesListingHouseRules(listing, [rule])),
      })),
    ];

    const items: FactRow[] = [
      {
        id: "rent",
        label: "Monthly rent",
        raw: ({ listing }) => String(listing.monthly_rent),
        render: ({ listing }) => {
          const overBy =
            maxRent !== undefined && listing.monthly_rent > maxRent
              ? listing.monthly_rent - maxRent
              : 0;
          return (
            <div>
              <strong className="tabular-nums">
                {formatPeso(listing.monthly_rent)}
              </strong>
              {overBy > 0 && (
                <p className="text-error-text mt-0.5 text-xs font-semibold">
                  {formatPeso(overBy)} over budget
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "rooms",
        label: "Rooms available",
        raw: ({ listing }) => String(listing.available_rooms),
        render: ({ listing }) => availabilityPill(listing),
      },
      {
        id: "location",
        label: "Location",
        raw: ({ listing }) =>
          [listing.address, listing.city].filter(Boolean).join(", "),
        render: ({ listing }) =>
          [listing.address, listing.city].filter(Boolean).join(", ") ||
          "Not listed",
      },
      ...(center
        ? [
            {
              id: "distance",
              label: "Approx. distance",
              raw: ({ listing }: RankedPlace) => {
                const coords = listingCoordinates(listing);
                if (!coords) return "";
                return distanceKm(center, coords).toFixed(1);
              },
              render: ({ listing }: RankedPlace) => {
                const coords = listingCoordinates(listing);
                if (!coords) return "Unavailable";
                return (
                  <span className="tabular-nums">
                    {formatDistance(distanceKm(center, coords))}
                  </span>
                );
              },
            },
          ]
        : []),
      {
        id: "type",
        label: "Property and room type",
        raw: ({ listing }) =>
          [listing.property_type, listing.occupancy_type]
            .filter(Boolean)
            .join(" · "),
        render: ({ listing }) =>
          [listing.property_type, listing.occupancy_type]
            .filter(Boolean)
            .join(" · ") || "Not listed",
      },
      {
        id: "gender",
        label: "Gender policy",
        raw: ({ listing }) => listing.allowed_gender ?? "",
        render: ({ listing }) => listing.allowed_gender || "Any / Co-ed",
      },
      ...mustHaveRows,
    ];

    if (!onlyDifferences) return items;
    return items.filter(
      (row) =>
        row.mustHave || new Set(orderedPlaces.map((p) => row.raw(p))).size > 1,
    );
  }, [
    orderedPlaces,
    center,
    maxRent,
    mustHaveFeatures,
    mustHaveRules,
    onlyDifferences,
  ]);

  const best = bestMatch.best;
  const matchTone = !best
    ? "bg-error-bg text-error-text"
    : bestMatch.noneFitsEverything
      ? "bg-warn-bg text-warn"
      : "bg-good-bg text-good";
  const matchNotes = best
    ? [
        ...(bestMatch.noneFitsEverything ? [missSummary(best.misses)] : []),
        ...bestMatch.reasons,
      ].filter(Boolean)
    : [];

  return (
    <div className="w-full">
      {/* Page Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Compare places</h1>
          <p className="text-muted-foreground text-sm">
            {listings.length} selected{" "}
            {listings.length === 1 ? "place" : "places"}
          </p>
        </div>
        <Link
          href={FAVORITES_PATH}
          className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle focus-visible:outline-ring inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-[0.82rem] font-[710] transition-colors focus-visible:outline-2"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Favorites
        </Link>
      </div>

      {droppedCount > 0 && (
        <div
          role="status"
          className="border-divider bg-warn-bg text-warn mb-4 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm"
        >
          <AlertCircle className="size-4 shrink-0" />
          <p>
            {droppedCount === 1
              ? "1 place you picked isn't in your Favorites anymore, or is no longer available, so it's left out."
              : `${droppedCount} places you picked aren't in your Favorites anymore, or are no longer available, so they're left out.`}
          </p>
        </div>
      )}

      {/* What matters to you */}
      <section
        aria-labelledby="compare-settings-heading"
        className="border-divider bg-surface rounded-xl border p-4"
      >
        <h2
          id="compare-settings-heading"
          className="text-[1.12rem] font-bold tracking-tight"
        >
          What matters to you
        </h2>

        <div className="mt-3 grid gap-[13px]">
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)] gap-x-3 gap-y-[9px] max-[720px]:grid-cols-2">
            {/* Budget */}
            <label className="text-muted-foreground grid min-w-0 gap-1 text-[0.8125rem] font-semibold">
              <span>Monthly budget (₱)</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={budgetText}
                onChange={(e) => setBudgetText(e.target.value)}
                placeholder="No limit"
                className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-10 w-full min-w-0 rounded-lg border px-2.5 py-2 text-sm font-normal focus-visible:outline-2"
              />
            </label>

            {/* Near (spans full row on mobile <= 720px) */}
            <div className="min-w-0 max-[720px]:col-span-2 max-[720px]:row-start-2">
              <PlaceLookup
                key={resetKey}
                center={center}
                onCenterChange={changeCenter}
              />
            </div>

            {/* Priority */}
            <label className="text-muted-foreground grid min-w-0 gap-1 text-[0.8125rem] font-semibold">
              <span>Priority</span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ComparePriority)}
                className="border-divider bg-background text-foreground focus-visible:outline-ring min-h-10 w-full min-w-0 rounded-lg border px-2.5 py-2 text-sm font-normal focus-visible:outline-2"
              >
                {COMPARE_PRIORITIES.map((option) => (
                  <option
                    key={option}
                    value={option}
                    disabled={option === "distance" && !center}
                  >
                    {PRIORITY_LABELS[option]}
                    {option === "distance" && !center
                      ? " (set Near first)"
                      : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Collapsible Must-haves */}
          <details className="border-divider border-y">
            <summary className="text-accent-foreground cursor-pointer py-[9px] text-[0.85rem] font-[680] select-none">
              <SlidersHorizontal
                aria-hidden="true"
                className="mr-1.5 inline size-4 align-[-3px]"
              />
              Must-haves
              {mustHaveCount > 0 ? ` (${mustHaveCount} selected)` : ""}
            </summary>

            <div className="grid gap-3 pb-3">
              {FEATURE_CATEGORIES.map((category) => (
                <fieldset key={category.id} className="min-w-0 border-0 p-0">
                  <legend className="text-muted-foreground mb-[7px] text-[0.8rem] font-[660]">
                    {category.title}
                  </legend>
                  <div className="flex flex-wrap gap-[7px]">
                    {category.options.map((option) => {
                      const checked = mustHaveFeatures.includes(option);
                      return (
                        <label
                          key={option}
                          className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[7px] border px-2 py-[3px] text-[0.8rem] transition-colors ${
                            checked
                              ? "border-ring bg-accent text-accent-foreground"
                              : "border-divider bg-surface text-foreground hover:bg-subtle"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggle(setMustHaveFeatures, option)}
                            className="size-4"
                          />
                          <span>{option}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}

              <fieldset className="min-w-0 border-0 p-0">
                <legend className="text-muted-foreground mb-[7px] text-[0.8rem] font-[660]">
                  House rules
                </legend>
                <div className="flex flex-wrap gap-[7px]">
                  {HOUSE_RULES_OPTIONS.map((rule) => {
                    const checked = mustHaveRules.includes(rule);
                    return (
                      <label
                        key={rule}
                        className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[7px] border px-2 py-[3px] text-[0.8rem] transition-colors ${
                          checked
                            ? "border-ring bg-accent text-accent-foreground"
                            : "border-divider bg-surface text-foreground hover:bg-subtle"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(setMustHaveRules, rule)}
                          className="size-4"
                        />
                        <span>{rule}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          </details>

          {hasAnyPreference && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetPreferences}
                className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border px-2.5 text-[0.82rem] font-[710] transition-colors"
              >
                Reset
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Best Match Summary Banner */}
      <section
        aria-labelledby="compare-match-heading"
        className={`mt-4 mb-[23px] flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 rounded-xl px-4 py-3.5 ${matchTone}`}
      >
        <div className="flex min-w-0 items-center gap-3.5">
          {best && (
            <Link
              href={listingPagePath(best.listing.id)}
              tabIndex={-1}
              aria-hidden="true"
              className="bg-surface relative hidden h-20 w-28 shrink-0 overflow-hidden rounded-lg min-[420px]:block"
            >
              {listingPhoto(best.listing) ? (
                <Image
                  src={listingPhoto(best.listing)}
                  alt=""
                  fill
                  sizes="112px"
                  className="object-cover"
                />
              ) : (
                <span className="text-accent-foreground grid size-full place-items-center">
                  <Building2 className="size-6" strokeWidth={1.5} />
                </span>
              )}
            </Link>
          )}

          <div className="grid min-w-0 gap-1">
            <div className="flex items-center gap-1.5">
              {best ? (
                <BadgeCheck className="size-5 shrink-0" aria-hidden="true" />
              ) : (
                <Ban className="size-5 shrink-0" aria-hidden="true" />
              )}
              <h2
                id="compare-match-heading"
                className="text-[1.12rem] font-bold tracking-tight"
              >
                {!best
                  ? "No best match"
                  : bestMatch.noneFitsEverything
                    ? "Closest match"
                    : "Best match"}
              </h2>
            </div>

            {best ? (
              <>
                <Link
                  href={listingPagePath(best.listing.id)}
                  className="font-bold underline-offset-2 hover:underline"
                >
                  {best.listing.title}
                </Link>
                {matchNotes.length > 0 && (
                  <p className="text-[0.82rem]">{matchNotes.join(" · ")}</p>
                )}
              </>
            ) : (
              <p className="text-[0.82rem]">
                Every place here is full, or its gender policy doesn&apos;t
                match your profile.
              </p>
            )}
          </div>
        </div>

        {best && (
          <div className="flex flex-wrap items-center gap-1.5 text-[0.81rem]">
            <strong className="text-[1.27rem] font-bold tabular-nums">
              {formatPeso(best.listing.monthly_rent)}
            </strong>
            <span>/ month</span>
            <span className="ml-1.5">
              {availabilityPill(best.listing, true)}
            </span>
          </div>
        )}
      </section>

      {/* Side by Side Table */}
      <section aria-labelledby="compare-table-heading">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3.5 gap-y-[7px]">
          <h2
            id="compare-table-heading"
            className="text-[1.12rem] font-bold tracking-tight"
          >
            Side by side
          </h2>
          <label className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-[0.83rem]">
            <input
              type="checkbox"
              checked={onlyDifferences}
              onChange={(e) => setOnlyDifferences(e.target.checked)}
              className="size-4"
            />
            Show differences only
          </label>
        </div>

        <div className="border-divider bg-surface overflow-hidden rounded-xl border">
          <table
            className="compare-table"
            aria-labelledby="compare-table-heading"
          >
            <thead>
              <tr>
                <td>
                  <span className="sr-only">Listing details</span>
                </td>
                {orderedPlaces.map(({ listing }) => {
                  const photo = listingPhoto(listing);
                  return (
                    <th key={listing.id} scope="col">
                      <Link
                        href={listingPagePath(listing.id)}
                        className="hover:text-accent-foreground grid gap-[7px] hover:underline"
                      >
                        <span className="bg-background relative block aspect-[17/9] max-h-[104px] w-full overflow-hidden rounded-[6px]">
                          {photo ? (
                            <Image
                              src={photo}
                              alt=""
                              fill
                              sizes="(max-width: 720px) 50vw, 240px"
                              className="object-cover"
                            />
                          ) : (
                            <span className="text-accent-foreground grid size-full place-items-center">
                              <Building2 className="size-6" strokeWidth={1.5} />
                            </span>
                          )}
                        </span>
                        <span className="font-bold">{listing.title}</span>
                      </Link>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={orderedPlaces.length + 1}
                    className="compare-no-differences text-muted-foreground py-[23px] text-center"
                  >
                    These places share all the details shown.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    className={row.mustHave ? "bg-accent/35" : undefined}
                  >
                    <th scope="row" className="text-[0.8rem] font-semibold">
                      <span className="block">{row.label}</span>
                      {row.mustHave && (
                        <span className="bg-primary text-primary-foreground mt-1 inline-flex rounded-[5px] px-1.5 py-px text-[10px] font-bold">
                          Must-have
                        </span>
                      )}
                    </th>
                    {orderedPlaces.map((place) => (
                      <td key={place.listing.id}>
                        <span
                          className="compare-mobile-name"
                          aria-hidden="true"
                        >
                          {place.listing.title}
                        </span>
                        {row.render(place)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

type LookupStatus = "idle" | "searching" | "no-results" | "failed";
const PLACE_SEARCH_OPTIONS = { ...RENTAL_PLACE_SEARCH, limit: 5 };

function PlaceLookup({
  center,
  onCenterChange,
}: {
  center: SearchCenter | null;
  onCenterChange: (center: SearchCenter | null) => void;
}) {
  const [query, setQuery] = useState(center?.label ?? "");
  const [places, setPlaces] = useState<PlaceResult[]>([]);
  const [status, setStatus] = useState<LookupStatus>("idle");
  const inputId = useId();

  const findPlaces = async () => {
    if (!query.trim() || status === "searching") return;
    setStatus("searching");
    setPlaces([]);
    try {
      const found = await searchPlaces(query, PLACE_SEARCH_OPTIONS);
      setPlaces(found);
      setStatus(found.length > 0 ? "idle" : "no-results");
    } catch (error) {
      console.error("Place lookup failed:", error);
      setStatus("failed");
    }
  };

  const pickPlace = (place: PlaceResult) => {
    onCenterChange({ lat: place.lat, lng: place.lng, label: place.shortName });
    setQuery(place.shortName);
    setPlaces([]);
  };

  const clearPlace = () => {
    onCenterChange(null);
    setQuery("");
    setPlaces([]);
    setStatus("idle");
  };

  return (
    <div className="relative grid min-w-0 gap-1">
      <label
        htmlFor={inputId}
        className="text-muted-foreground text-[0.8125rem] font-semibold"
      >
        Near
      </label>
      <div className="flex items-center gap-1.5">
        <input
          id={inputId}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void findPlaces();
            }
          }}
          placeholder="School or workplace"
          className="border-divider bg-background text-foreground placeholder:text-muted-foreground focus-visible:outline-ring min-h-10 w-full min-w-0 rounded-lg border px-2.5 py-2 text-sm focus-visible:outline-2"
        />
        {center && (
          <button
            type="button"
            onClick={clearPlace}
            aria-label="Clear location"
            title="Clear location"
            className="border-divider bg-surface text-muted-foreground hover:border-accent-foreground hover:text-foreground inline-grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg border transition-colors"
          >
            <X className="size-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => void findPlaces()}
          disabled={!query.trim() || status === "searching"}
          className="border-divider bg-surface text-foreground hover:border-accent-foreground hover:bg-subtle inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[0.82rem] font-[710] transition-colors disabled:cursor-not-allowed disabled:opacity-55"
        >
          {status === "searching" ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Search className="size-3.5" />
          )}
          Find
        </button>
      </div>

      {places.length > 0 && (
        <ul
          aria-label="Places found"
          className="border-divider bg-surface absolute top-full right-0 left-0 z-20 mt-1 grid gap-0.5 rounded-lg border p-1 shadow-lg"
        >
          {places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                onClick={() => pickPlace(place)}
                className="text-foreground hover:bg-accent hover:text-accent-foreground flex w-full cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors"
              >
                <MapPin className="text-accent-foreground mt-0.5 size-3.5 shrink-0" />
                <span className="line-clamp-2">{place.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {status === "no-results" && (
        <p role="status" className="text-muted-foreground text-xs">
          No places found. Try another name.
        </p>
      )}
      {status === "failed" && (
        <p role="alert" className="text-error-text text-xs">
          Couldn&apos;t look that up right now.
        </p>
      )}
    </div>
  );
}
