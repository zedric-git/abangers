"use client";

import { useEffect, useId, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Building,
  Check,
  ChevronDown,
  Loader2,
  MapPin,
  Search,
  Trophy,
  X,
} from "lucide-react";
import type { ListingPreview } from "@/types/listing";
import {
  FEATURE_CATEGORIES,
  HOUSE_RULES_OPTIONS,
} from "@/lib/listing-features";
import {
  buildCompareTable,
  missSummary,
  rankComparedListings,
  type BestMatchResult,
  type CompareCell,
  type CompareRow,
  type RankedPlace,
} from "@/lib/compare-listings";
import {
  COMPARE_PRIORITIES,
  compareSearchParams,
  parseBudget,
  parseCompareSearchParams,
  type ComparePriority,
} from "@/lib/validations/compare";
import { formatDistance, type SearchCenter } from "@/lib/geo";
import {
  RENTAL_PLACE_SEARCH,
  searchPlaces,
  type PlaceResult,
} from "@/lib/nominatim";
import { listingStatusView } from "@/lib/listing-status-view";
import { cn } from "@/lib/utils";

const FAVORITES_PATH = "/dashboard/renter/favorites";

// A compared place's own page, which leads back to Favorites (#309).
function listingPagePath(listingId: string): string {
  return `/dashboard/renter/listings/${listingId}?from=favorites`;
}

function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString("en-US")}`;
}

// "What matters most", in the order the control shows them.
const PRIORITY_LABELS: Record<ComparePriority, string> = {
  balanced: "Balanced",
  price: "Price",
  distance: "Distance",
  features: "Features",
};

interface CompareListingsViewProps {
  /** The places to compare, 2 to 4, in the order the renter picked them. */
  listings: ListingPreview[];
  /** How many picked places couldn't be loaded: removed, or no longer available. */
  droppedCount: number;
  /** The renter's profile gender, or null (see rankComparedListings). */
  renterGender: string | null;
}

/**
 * The compare page (S3-15.1, #335): "What matters to you" above the best
 * match (S3-15.2, #336) and a table of the picked places, one column each,
 * the best match first.
 *
 * Every change to what matters goes into the URL, like Find a Place's
 * filters: with the browser's History API, so the page's server query
 * doesn't run again on each change. The pick and the table come from
 * rankComparedListings and buildCompareTable (src/lib/compare-listings.ts),
 * which are unit-tested.
 */
export default function CompareListingsView({
  listings,
  droppedCount,
  renterGender,
}: CompareListingsViewProps) {
  const pathname = usePathname();

  // What the URL says matters: the budget, must-haves, place and what
  // matters most. It's read
  // here, from the URL the browser has, not passed down from the page:
  // Back and Forward reuse the page's server render from Next's client
  // cache, so what the page read can be older than the URL the renter
  // left, and the effect below would then write the old values over it.
  const searchParams = useSearchParams();
  const [initialParams] = useState(() =>
    parseCompareSearchParams(searchParams),
  );

  // The budget box's text, and the budget it means (same rule as the URL).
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

  // The school or workplace to measure from (null until one is looked up).
  const [center, setCenter] = useState<SearchCenter | null>(() =>
    initialParams.lat !== undefined && initialParams.lng !== undefined
      ? {
          lat: initialParams.lat,
          lng: initialParams.lng,
          label: initialParams.near ?? null,
        }
      : null,
  );

  // What matters most. Distance needs a place, so the URL only keeps it
  // with one (parseCompareParams).
  const [priority, setPriority] = useState<ComparePriority>(
    initialParams.priority,
  );

  // Setting or clearing the place to measure from. Without one, Distance
  // can't matter most: it goes back to Balanced.
  const changeCenter = (next: SearchCenter | null) => {
    setCenter(next);
    if (!next) {
      setPriority((current) => (current === "distance" ? "balanced" : current));
    }
  };

  const [onlyDifferences, setOnlyDifferences] = useState(false);
  // "What matters to you" is folded on phones; from md up it's always open.
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const panelBodyId = useId();
  const budgetInputId = useId();

  // The compared places' ids, as one string, so the effect below only
  // runs when the places change, not on every render.
  const idsKey = listings.map((listing) => listing.id).join(",");

  // The URL follows every change, so a reload or the Back button opens the
  // same comparison. It keeps only the places shown, in the order picked:
  // an id that couldn't be loaded is left out.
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

    // Written a moment later, not straight away (#347, #350). Next connects
    // replaceState to its router in an effect of its own, and React runs
    // this effect before that one when the page first opens (a reload, a
    // typed URL, a link opened in a new tab). Written straight away, that
    // first write would skip Next and wipe what Next keeps in this history
    // entry, and Back to this page would then change the URL but leave the
    // other page on screen. A change before the moment is up (the next
    // keystroke in the budget box) cancels this write and makes its own.
    const timeout = window.setTimeout(() => {
      // The URL already says this: the usual case when the page opens,
      // since what matters came from it (and Favorites' link writes the
      // commas in `ids` as %2C, as this does). Nothing to tell Next.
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

  // The best match, and every place in order (S3-15.2, #336).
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

  // The table's columns follow the ranking: the best match first.
  const sections = useMemo(
    () =>
      buildCompareTable(
        bestMatch.ranked.map((place) => place.listing),
        {
          maxRent,
          features: mustHaveFeatures,
          rules: mustHaveRules,
          center,
        },
      ),
    [bestMatch, maxRent, mustHaveFeatures, mustHaveRules, center],
  );

  // "Only show differences" hides the rows that are the same for every
  // place, except a must-have: "none of these has it" is worth seeing.
  const isHidden = (row: CompareRow) =>
    onlyDifferences && row.same && !row.mustHave;
  const shownSections = sections
    .map((section) => ({
      ...section,
      rows: section.rows.filter((row) => !isHidden(row)),
    }))
    .filter((section) => section.rows.length > 0);
  const hiddenRowCount = sections
    .flatMap((section) => section.rows)
    .filter(isHidden).length;

  const toggle = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    item: string,
  ) => {
    setter((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item],
    );
  };

  const mustHaveCount = mustHaveFeatures.length + mustHaveRules.length;

  // What a folded panel says on a phone.
  const panelSummary =
    [
      maxRent !== undefined ? `Up to ${formatPeso(maxRent)}` : null,
      mustHaveCount > 0
        ? `${mustHaveCount} must-have${mustHaveCount === 1 ? "" : "s"}`
        : null,
      center ? `Near ${center.label ?? "your pin"}` : null,
      priority !== "balanced"
        ? `${PRIORITY_LABELS[priority]} matters most`
        : null,
    ]
      .filter(Boolean)
      .join(" · ") || "Budget, must-haves and a place to be near";

  return (
    <div className="w-full space-y-6">
      {/* Header, like Favorites' */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs font-medium"
          >
            <span className="text-zinc-400 dark:text-zinc-500">Renter</span>
            <span className="text-zinc-400 dark:text-zinc-500">/</span>
            <Link
              href={FAVORITES_PATH}
              className="text-zinc-400 hover:text-purple-600 dark:text-zinc-500 dark:hover:text-purple-400"
            >
              Favorites
            </Link>
            <span className="text-zinc-400 dark:text-zinc-500">/</span>
            <span
              aria-current="page"
              className="font-semibold text-purple-600 dark:text-purple-400"
            >
              Compare
            </span>
          </nav>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Compare places
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {listings.length} saved places side by side.
          </p>
        </div>

        <Link
          href={FAVORITES_PATH}
          className="inline-flex h-10 items-center gap-2 self-start rounded-xl border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 shadow-2xs transition-colors hover:border-purple-300 hover:text-purple-700 sm:self-auto dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:border-purple-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Favorites
        </Link>
      </div>

      {/* Picked places that couldn't be loaded */}
      {droppedCount > 0 && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p>
            {droppedCount === 1
              ? "1 place you picked isn't in your Favorites anymore, or is no longer available, so it's left out."
              : `${droppedCount} places you picked aren't in your Favorites anymore, or are no longer available, so they're left out.`}
          </p>
        </div>
      )}

      {/* What matters to you */}
      <section
        aria-labelledby={`${panelBodyId}-heading`}
        className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id={`${panelBodyId}-heading`}
              className="text-sm font-bold text-zinc-900 dark:text-zinc-100"
            >
              What matters to you
            </h2>
            <p className="mt-0.5 hidden text-xs text-zinc-500 md:block dark:text-zinc-400">
              The best match and the table follow what you set here.
            </p>
            {!isPanelOpen && (
              <p className="mt-0.5 truncate text-xs text-zinc-500 md:hidden dark:text-zinc-400">
                {panelSummary}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsPanelOpen((open) => !open)}
            aria-expanded={isPanelOpen}
            aria-controls={panelBodyId}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:border-purple-300 hover:text-purple-700 md:hidden dark:border-zinc-700 dark:text-zinc-300"
          >
            {isPanelOpen ? "Hide" : "Edit"}
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform",
                isPanelOpen && "rotate-180",
              )}
            />
          </button>
        </div>

        <div
          id={panelBodyId}
          className={cn("mt-4 space-y-5", !isPanelOpen && "hidden md:block")}
        >
          {/* grid-cols-1, not the default auto column: a long place name
              would otherwise stretch the column past a phone's screen. */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Budget */}
            <div>
              <label
                htmlFor={budgetInputId}
                className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                Budget (most you&apos;d pay a month)
              </label>
              <div className="relative">
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-semibold text-zinc-400"
                >
                  ₱
                </span>
                <input
                  id={budgetInputId}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={100}
                  value={budgetText}
                  onChange={(e) => setBudgetText(e.target.value)}
                  placeholder="No limit"
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50/70 py-2 pr-9 pl-7 text-xs font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-purple-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
                />
                {budgetText && (
                  <button
                    type="button"
                    onClick={() => setBudgetText("")}
                    aria-label="Clear budget"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Near */}
            <PlaceLookup center={center} onCenterChange={changeCenter} />
          </div>

          {/* Must-haves */}
          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Must-haves
              </p>
              {mustHaveCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMustHaveFeatures([]);
                    setMustHaveRules([]);
                  }}
                  className="cursor-pointer text-[11px] font-semibold text-purple-600 hover:underline dark:text-purple-400"
                >
                  Clear must-haves
                </button>
              )}
            </div>
            <div className="mt-2 space-y-2.5">
              {FEATURE_CATEGORIES.map((category) => (
                <ChipGroup
                  key={category.id}
                  title={category.title}
                  options={category.options}
                  selected={mustHaveFeatures}
                  onToggle={(option) => toggle(setMustHaveFeatures, option)}
                />
              ))}
              <ChipGroup
                title="House rules"
                options={HOUSE_RULES_OPTIONS}
                selected={mustHaveRules}
                onToggle={(rule) => toggle(setMustHaveRules, rule)}
              />
            </div>
          </div>

          {/* What matters most */}
          <PriorityPicker
            value={priority}
            onChange={setPriority}
            centerLabel={center ? (center.label ?? "your pin") : null}
          />
        </div>
      </section>

      {/* The best match */}
      <BestMatchCard result={bestMatch} />

      {/* The table */}
      <section
        aria-label="Comparison"
        className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {onlyDifferences && hiddenRowCount > 0
              ? `${hiddenRowCount} row${hiddenRowCount === 1 ? "" : "s"} that ${hiddenRowCount === 1 ? "is" : "are"} the same for every place ${hiddenRowCount === 1 ? "is" : "are"} hidden.`
              : "Scroll sideways to see every place."}
          </p>
          <button
            type="button"
            role="switch"
            aria-checked={onlyDifferences}
            onClick={() => setOnlyDifferences((on) => !on)}
            className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
          >
            <span
              aria-hidden
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors",
                onlyDifferences
                  ? "bg-purple-600"
                  : "bg-zinc-300 dark:bg-zinc-700",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform",
                  onlyDifferences && "translate-x-4",
                )}
              />
            </span>
            Only show differences
          </button>
        </div>

        {shownSections.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            These places are the same on every row.
          </p>
        ) : (
          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-left text-xs">
              <caption className="sr-only">
                {listings.length} saved places compared, one column each, the
                best match first
              </caption>
              <thead>
                <tr>
                  <td className="sticky left-0 z-10 w-28 min-w-28 border-r border-b border-zinc-200 bg-white p-3 align-bottom text-[11px] font-medium text-zinc-400 sm:w-44 sm:min-w-44 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500">
                    {listings.length} places
                  </td>
                  {bestMatch.ranked.map((place) => (
                    <PlaceHeader
                      key={place.listing.id}
                      place={place}
                      pick={
                        place !== bestMatch.best
                          ? null
                          : bestMatch.noneFitsEverything
                            ? "closest"
                            : "best"
                      }
                    />
                  ))}
                </tr>
              </thead>
              {shownSections.map((section) => (
                <tbody key={section.id}>
                  <tr>
                    <th
                      scope="rowgroup"
                      colSpan={listings.length + 1}
                      className="border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-[11px] font-bold tracking-wide text-zinc-500 uppercase dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-400"
                    >
                      <span className="sticky left-3 inline-block">
                        {section.title}
                      </span>
                    </th>
                  </tr>
                  {section.rows.map((row) => (
                    <CompareTableRow
                      key={row.id}
                      row={row}
                      centerLabel={center?.label ?? null}
                    />
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * "What matters most": Balanced, Price, Distance or Features, as radio
 * buttons that look like one segmented control. Distance is off until
 * there's a place to measure from.
 */
function PriorityPicker({
  value,
  onChange,
  centerLabel,
}: {
  value: ComparePriority;
  onChange: (priority: ComparePriority) => void;
  /** The place distances are measured from, or null without one. */
  centerLabel: string | null;
}) {
  const name = useId();
  const descriptionId = useId();
  const hasPlace = centerLabel !== null;

  const descriptions: Record<ComparePriority, string> = {
    balanced: hasPlace
      ? "Price, features and distance all count."
      : "Price and features both count.",
    price: "Cheaper places rank higher.",
    distance: `Places nearer ${centerLabel ?? "your place"} rank higher.`,
    features: "Places with more features rank higher.",
  };

  return (
    <fieldset
      aria-describedby={descriptionId}
      className="border-t border-zinc-100 pt-4 dark:border-zinc-800"
    >
      {/* A legend is hard to lay out; screen readers read this one, and
          everyone else sees the label below. */}
      <legend className="sr-only">What matters most</legend>
      <div className="sm:flex sm:items-start sm:gap-3">
        <p
          aria-hidden
          className="mb-1.5 text-xs font-medium text-zinc-500 sm:mb-0 sm:w-36 sm:shrink-0 sm:pt-2 dark:text-zinc-400"
        >
          What matters most
        </p>
        <div className="min-w-0">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-200 bg-zinc-50/70 p-1 min-[420px]:grid-cols-4 sm:inline-grid dark:border-zinc-800 dark:bg-zinc-950">
            {COMPARE_PRIORITIES.map((option) => {
              const checked = value === option;
              const disabled = option === "distance" && !hasPlace;
              return (
                <label
                  key={option}
                  className={cn(
                    "relative",
                    disabled ? "cursor-not-allowed" : "cursor-pointer",
                  )}
                >
                  {/* The real radio button, hidden: it keeps the arrow
                      keys and screen readers working. */}
                  <input
                    type="radio"
                    name={name}
                    value={option}
                    checked={checked}
                    disabled={disabled}
                    onChange={() => onChange(option)}
                    className="peer sr-only"
                  />
                  <span
                    className={cn(
                      "flex items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-purple-500",
                      checked
                        ? "bg-primary text-primary-foreground"
                        : disabled
                          ? "text-zinc-400 dark:text-zinc-600"
                          : "text-zinc-600 hover:bg-white hover:text-purple-700 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-purple-300",
                    )}
                  >
                    {PRIORITY_LABELS[option]}
                  </span>
                </label>
              );
            })}
          </div>
          <p
            id={descriptionId}
            className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400"
          >
            {descriptions[value]}
            {!hasPlace && " Set a place in Near to rank by distance."}
          </p>
        </div>
      </div>
    </fieldset>
  );
}

/**
 * The best match (S3-15.2, #336): the pick and why, then one line for each
 * other place with its rank and what holds it back. When none fits the
 * budget and must-haves, it says so and names the closest; when every
 * place is ruled out (full, or not for the renter), there's no pick.
 */
function BestMatchCard({ result }: { result: BestMatchResult }) {
  const { best, reasons, ranked, noneFitsEverything } = result;
  const others = best ? ranked.slice(1) : ranked;
  const headingId = useId();

  // Said to screen readers when the pick changes.
  const announcement = best
    ? `${noneFitsEverything ? "Closest" : "Best match"}: ${best.listing.title}`
    : "No best match";

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-2xl border border-purple-200 bg-white p-4 shadow-xs sm:p-5 dark:border-purple-900/60 dark:bg-zinc-900"
    >
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {best ? (
        <div className="flex items-start gap-3 sm:gap-4">
          <span className="relative hidden h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-zinc-100 min-[420px]:block dark:bg-zinc-800">
            {listingPhoto(best.listing) ? (
              <Image
                src={listingPhoto(best.listing)}
                alt=""
                fill
                sizes="112px"
                className="object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-zinc-400 dark:text-zinc-600">
                <Building className="h-6 w-6 stroke-[1.5]" />
              </span>
            )}
          </span>

          <div className="min-w-0 flex-1">
            <h2 id={headingId}>
              <span
                className={cn(
                  "flex items-center gap-1.5 text-[11px] font-bold tracking-wide uppercase",
                  noneFitsEverything
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-purple-600 dark:text-purple-400",
                )}
              >
                {noneFitsEverything ? (
                  <AlertCircle aria-hidden className="h-3.5 w-3.5" />
                ) : (
                  <Trophy aria-hidden className="h-3.5 w-3.5" />
                )}
                {noneFitsEverything
                  ? "None of these fits everything"
                  : "Best match for you"}
              </span>
              <span className="sr-only">. </span>
              <span className="mt-0.5 block text-base font-bold text-zinc-950 dark:text-zinc-50">
                {noneFitsEverything && "Closest: "}
                {best.listing.title}
              </span>
            </h2>

            {/* What the closest still misses */}
            {noneFitsEverything && (
              <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                {missSummary(best.misses)}
              </p>
            )}

            <ul className="mt-2 space-y-1">
              {reasons.map((reason) => (
                <li
                  key={reason}
                  className="flex items-start gap-1.5 text-xs text-zinc-700 dark:text-zinc-300"
                >
                  <Check
                    aria-hidden
                    className="mt-px h-3.5 w-3.5 shrink-0 stroke-[3] text-emerald-600 dark:text-emerald-400"
                  />
                  {reason}
                </li>
              ))}
            </ul>

            <Link
              href={listingPagePath(best.listing.id)}
              className="bg-primary text-primary-foreground hover:bg-primary-hover mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors"
            >
              View listing
              <ArrowRight aria-hidden className="h-3.5 w-3.5" />
              <span className="sr-only">: {best.listing.title}</span>
            </Link>
          </div>
        </div>
      ) : (
        <div>
          <h2
            id={headingId}
            className="flex items-center gap-1.5 text-sm font-bold text-zinc-950 dark:text-zinc-50"
          >
            <Ban aria-hidden className="h-4 w-4 text-rose-500" />
            No best match
          </h2>
          <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
            Every place here is full, or its gender policy doesn&apos;t match
            your profile.
          </p>
        </div>
      )}

      {/* The other places, best first */}
      {others.length > 0 && (
        <ol
          aria-label={best ? "The other places" : "The places"}
          className="mt-4 space-y-1.5 border-t border-zinc-100 pt-3 dark:border-zinc-800"
        >
          {others.map((place) => {
            const heldBack = place.ruledOut !== null || place.misses.length > 0;
            return (
              <li
                key={place.listing.id}
                className="flex items-start gap-2 text-xs"
              >
                <span
                  aria-hidden={!best}
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                    place.ruledOut !== null
                      ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
                  )}
                >
                  {best ? place.rank : <Ban className="h-3 w-3" />}
                </span>
                <span className="min-w-0 pt-0.5">
                  <Link
                    href={listingPagePath(place.listing.id)}
                    className="font-semibold text-zinc-900 hover:text-purple-600 hover:underline dark:text-zinc-100 dark:hover:text-purple-400"
                  >
                    {place.listing.title}
                  </Link>
                  <span aria-hidden className="text-zinc-400">
                    {" · "}
                  </span>
                  <span className="sr-only">: </span>
                  <span
                    className={cn(
                      heldBack
                        ? "font-medium text-rose-600 dark:text-rose-400"
                        : "text-zinc-500 dark:text-zinc-400",
                    )}
                  >
                    {place.mainReason}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

// A place's photo: its cover, or its first photo.
function listingPhoto(listing: ListingPreview): string {
  return listing.cover_image || listing.images?.[0] || "";
}

/**
 * The pick, as the card names it: the best match, or only the closest
 * when none of the places fits everything. Null for the other places.
 */
type PickKind = "best" | "closest" | null;

/**
 * Where a place stands, as a pill over its column: the pick, its rank, or
 * why it can't be the pick ("Not for you" is the gender policy).
 */
function PlaceBadge({ place, pick }: { place: RankedPlace; pick: PickKind }) {
  if (pick === "best") {
    return (
      <span className="bg-primary text-primary-foreground mb-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold">
        <Trophy aria-hidden className="h-3 w-3" />
        Best match
      </span>
    );
  }
  if (pick === "closest") {
    return (
      <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        <AlertCircle aria-hidden className="h-3 w-3" />
        Closest
      </span>
    );
  }
  if (place.ruledOut !== null) {
    return (
      <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
        <Ban aria-hidden className="h-3 w-3" />
        {place.ruledOut === "full" ? "No rooms left" : "Not for you"}
      </span>
    );
  }
  return (
    <span className="mb-2 inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
      #{place.rank}
    </span>
  );
}

/**
 * A compared place's column heading: where it ranks, its photo and name,
 * linking to its page.
 */
function PlaceHeader({ place, pick }: { place: RankedPlace; pick: PickKind }) {
  const { listing } = place;
  const photo = listingPhoto(listing);
  return (
    <th
      scope="col"
      className="min-w-40 border-b border-zinc-200 p-3 align-top font-normal sm:min-w-48 dark:border-zinc-800"
    >
      <PlaceBadge place={place} pick={pick} />
      <Link href={listingPagePath(listing.id)} className="group block">
        <span className="relative block aspect-[16/10] w-full overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800">
          {photo ? (
            <Image
              src={photo}
              alt=""
              fill
              sizes="(max-width: 640px) 160px, 220px"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-zinc-400 dark:text-zinc-600">
              <Building className="h-7 w-7 stroke-[1.5]" />
            </span>
          )}
        </span>
        <span className="mt-2 line-clamp-2 text-xs font-bold text-zinc-900 group-hover:text-purple-600 dark:text-zinc-100 dark:group-hover:text-purple-400">
          {listing.title}
        </span>
      </Link>
      <span className="mt-0.5 flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
        <MapPin className="h-3 w-3 shrink-0" />
        <span className="line-clamp-1">{listing.city || listing.address}</span>
      </span>
    </th>
  );
}

/** One row of the table: its name on the left (fixed on phones), then a cell per place. */
function CompareTableRow({
  row,
  centerLabel,
}: {
  row: CompareRow;
  centerLabel: string | null;
}) {
  // A must-have row is tinted all the way across. The row names stay put
  // while the table scrolls sideways, so theirs is a solid color.
  const rowTint = row.mustHave
    ? "bg-purple-50 dark:bg-[#21142d]"
    : "bg-white dark:bg-zinc-900";

  return (
    <tr>
      <th
        scope="row"
        className={cn(
          "sticky left-0 z-10 w-28 min-w-28 border-r border-b border-zinc-100 px-3 py-2.5 align-top font-medium text-zinc-700 sm:w-44 sm:min-w-44 dark:border-zinc-800 dark:text-zinc-300",
          rowTint,
        )}
      >
        <span className="block">{row.label}</span>
        {row.id === "distance" && centerLabel && (
          <span className="block text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
            from {centerLabel}
          </span>
        )}
        {row.mustHave && (
          <span className="bg-primary text-primary-foreground mt-1 inline-flex rounded-full px-1.5 py-px text-[10px] font-bold">
            Must-have
          </span>
        )}
      </th>
      {row.cells.map((cell, position) => (
        <td
          key={position}
          className={cn(
            "border-b border-zinc-100 px-3 py-2.5 align-top text-zinc-700 dark:border-zinc-800 dark:text-zinc-300",
            row.mustHave && rowTint,
          )}
        >
          <CellContent cell={cell} mustHave={row.mustHave} />
        </td>
      ))}
    </tr>
  );
}

// A small pill next to a highlighted value: "Lowest rent", "Nearest".
function GoodTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex rounded-full bg-emerald-100 px-1.5 py-px text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
      {children}
    </span>
  );
}

// "—" for nothing, with words for screen readers.
function Dash({ srText }: { srText: string }) {
  return (
    <>
      <span aria-hidden className="text-zinc-400 dark:text-zinc-500">
        —
      </span>
      <span className="sr-only">{srText}</span>
    </>
  );
}

function CellContent({
  cell,
  mustHave,
}: {
  cell: CompareCell;
  mustHave: boolean;
}) {
  switch (cell.kind) {
    case "rent":
      return (
        <div className="space-y-1">
          <p
            className={cn(
              "text-sm font-bold text-zinc-900 dark:text-zinc-100",
              cell.lowest && "text-emerald-700 dark:text-emerald-400",
            )}
          >
            {formatPeso(cell.rent)}
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {" "}
              / month
            </span>
          </p>
          {cell.lowest && <GoodTag>Lowest rent</GoodTag>}
          {cell.overBudgetBy > 0 && (
            <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
              {formatPeso(cell.overBudgetBy)} over budget
            </p>
          )}
        </div>
      );

    case "status": {
      const view = listingStatusView(cell.status);
      return (
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${view.badgeClassName}`}
        >
          {view.label}
        </span>
      );
    }

    case "rooms":
      return cell.available > 0 ? (
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
          {cell.available}
          {cell.total !== null && (
            <span className="font-normal text-zinc-500 dark:text-zinc-400">
              {" "}
              of {cell.total}
            </span>
          )}
        </span>
      ) : (
        <span className="font-semibold text-rose-600 dark:text-rose-400">
          None left
        </span>
      );

    case "distance":
      if (cell.km === null) return <Dash srText="Not on the map" />;
      return (
        <div className="space-y-1">
          <p
            className={cn(
              "font-semibold text-zinc-900 dark:text-zinc-100",
              cell.nearest && "text-emerald-700 dark:text-emerald-400",
            )}
          >
            {formatDistance(cell.km)}
          </p>
          {cell.nearest && <GoodTag>Nearest</GoodTag>}
        </div>
      );

    case "text":
      return cell.text ? (
        <p className="line-clamp-4 whitespace-pre-line">{cell.text}</p>
      ) : (
        <Dash srText="None" />
      );

    case "mark":
      if (cell.has) {
        return (
          <>
            <Check
              aria-hidden
              className={cn(
                "h-4 w-4 stroke-[3]",
                mustHave
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-purple-600 dark:text-purple-400",
              )}
            />
            <span className="sr-only">Yes</span>
          </>
        );
      }
      // A missing must-have stands out.
      return mustHave ? (
        <>
          <X aria-hidden className="h-4 w-4 stroke-[3] text-rose-500" />
          <span className="sr-only">No</span>
        </>
      ) : (
        <Dash srText="No" />
      );
  }
}

/** One group of must-have chips: a feature group of the listing form, or the house rules. */
function ChipGroup({
  title,
  options,
  selected,
  onToggle,
}: {
  title: string;
  options: readonly string[];
  selected: readonly string[];
  onToggle: (option: string) => void;
}) {
  const titleId = useId();
  return (
    <div className="sm:flex sm:items-start sm:gap-3">
      <p
        id={titleId}
        className="mb-1 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase sm:mb-0 sm:w-36 sm:shrink-0 sm:pt-1.5 dark:text-zinc-500"
      >
        {title}
      </p>
      <div
        role="group"
        aria-labelledby={titleId}
        className="flex flex-wrap gap-1.5"
      >
        {options.map((option) => {
          const pressed = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={pressed}
              onClick={() => onToggle(option)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors",
                pressed
                  ? "bg-primary text-primary-foreground hover:bg-primary-hover border-purple-600"
                  : "border-zinc-200 bg-white text-zinc-600 hover:border-purple-300 hover:text-purple-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-purple-600",
              )}
            >
              {pressed && <Check aria-hidden className="h-3 w-3 stroke-[3]" />}
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

type LookupStatus = "idle" | "searching" | "no-results" | "failed";

// Up to 5 places to pick from: in the Philippines, Metro Cebu first.
const PLACE_SEARCH_OPTIONS = { ...RENTAL_PLACE_SEARCH, limit: 5 };

/**
 * "Near": a school or workplace to measure each place from. Like Find a
 * Place's "Near" box (NearbySearch), but without a radius: one Nominatim
 * lookup per press of Find (or Enter), never while typing (AGENTS.md,
 * "Maps and location").
 */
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
    <div>
      <label
        htmlFor={inputId}
        className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
      >
        Near (optional)
      </label>
      <div className="flex items-center gap-2">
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
          placeholder="Your school or workplace..."
          className="w-full min-w-0 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-xs font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-purple-500 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100"
        />
        <button
          type="button"
          onClick={() => void findPlaces()}
          disabled={!query.trim() || status === "searching"}
          className="bg-primary text-primary-foreground hover:bg-primary-hover inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {status === "searching" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Search className="h-3.5 w-3.5" />
          )}
          Find
        </button>
      </div>

      {places.length > 0 && (
        <ul
          aria-label="Places found"
          className="mt-1.5 space-y-0.5 rounded-xl border border-zinc-200 bg-white p-1 shadow-xs dark:border-zinc-800 dark:bg-zinc-950"
        >
          {places.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                onClick={() => pickPlace(place)}
                className="flex w-full cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-zinc-700 transition-colors hover:bg-purple-50 hover:text-purple-800 dark:text-zinc-300 dark:hover:bg-purple-950/40 dark:hover:text-purple-200"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-600 dark:text-purple-400" />
                <span className="line-clamp-2">{place.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {status === "no-results" && (
        <p
          role="status"
          className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400"
        >
          No places found. Try another name.
        </p>
      )}
      {status === "failed" && (
        <p
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-[11px] text-rose-600 dark:text-rose-400"
        >
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
          Couldn&apos;t look that up right now. Try again in a moment.
        </p>
      )}

      {center && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-purple-200/80 bg-purple-50/70 px-3 py-2 text-xs dark:border-purple-900/50 dark:bg-purple-950/30">
          <span className="flex min-w-0 items-center gap-1.5 text-purple-900 dark:text-purple-200">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-purple-600 dark:text-purple-400" />
            <span className="truncate">
              Distances from <strong>{center.label ?? "your pin"}</strong>
            </span>
          </span>
          <button
            type="button"
            onClick={clearPlace}
            className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-lg px-1.5 py-0.5 font-semibold text-purple-700 transition-colors hover:bg-purple-100 dark:text-purple-300 dark:hover:bg-purple-900/40"
          >
            <X className="h-3 w-3" />
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
