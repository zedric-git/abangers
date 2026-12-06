import type { ListingPreview } from "@/types/listing";
import {
  ALL_CANONICAL_FEATURES,
  FEATURE_CATEGORIES,
} from "@/lib/listing-features";
import { canonicalizeFeature } from "@/lib/amenity-aliases";
import { STANDARD_HOUSE_RULES, parseHouseRules } from "@/lib/house-rules";
import {
  distanceKm,
  formatDistance,
  listingCoordinates,
  type SearchCenter,
} from "@/lib/geo";
import type { ListingStatus } from "@/lib/listing-status-view";
import { parseAvailabilityStatus } from "@/lib/validations/listing";

/**
 * Comparing a renter's saved places side by side (S3-15, #332), without
 * any React, so it can be unit-tested (compare-listings.test.ts). It runs
 * in the browser, like Find a Place's filters: the compare page has at
 * most 4 places, already loaded.
 *
 * - listingFacts: what each place has, read the same way as Find a Place
 *   reads it, so "WiFi" counts as Wi-Fi Included.
 * - buildCompareTable: the compare page's table (S3-15.1, #335).
 */

/** What the renter says matters (the compare page's "What matters to you"). */
export interface ComparePreferences {
  /** The most they'd pay a month. None means no budget. */
  maxRent?: number;
  /** Must-have features: the listing form's options. */
  features: readonly string[];
  /** Must-have house rules: the five standard rules. */
  rules: readonly string[];
  /** The school or workplace to measure from, or null. */
  center: SearchCenter | null;
}

/** What one place has, as the comparison reads it. */
export interface ListingFacts {
  /**
   * The listing form's options it has (ALL_CANONICAL_FEATURES), from any
   * of its 7 feature columns, after aliases: the seed's "WiFi" counts as
   * "Wi-Fi Included", as in Find a Place's filters (src/lib/filter-listings.ts).
   */
  features: ReadonlySet<string>;
  /** What its feature columns have that's none of the form's options, as written. */
  otherFeatures: readonly string[];
  /** The standard house rules it ticks (parseHouseRules: free text never counts). */
  rules: ReadonlySet<string>;
  /** Its house rules' free-text notes, or "" when there are none. */
  ruleNotes: string;
  /**
   * The straight-line distance from the renter's place in kilometers, or
   * null with no place set or no pin on the listing.
   */
  distanceKm: number | null;
}

// The 7 feature columns, in the listing form's order.
const FEATURE_COLUMNS = FEATURE_CATEGORIES.map((category) => category.column);

/** Reads what one place has. */
export function listingFacts(
  listing: ListingPreview,
  center: SearchCenter | null,
): ListingFacts {
  const features = new Set<string>();
  const otherFeatures: string[] = [];

  for (const column of FEATURE_COLUMNS) {
    for (const raw of listing[column] ?? []) {
      const feature = canonicalizeFeature(raw);
      if (!feature) continue;

      if (ALL_CANONICAL_FEATURES.includes(feature)) {
        features.add(feature);
      } else if (
        !otherFeatures.some(
          (other) => other.toLowerCase() === feature.toLowerCase(),
        )
      ) {
        otherFeatures.push(feature);
      }
    }
  }

  const { rules, notes } = parseHouseRules(listing.house_rules);
  const pin = listingCoordinates(listing);

  return {
    features,
    otherFeatures,
    rules: new Set(rules),
    ruleNotes: notes,
    distanceKm: center && pin ? distanceKm(center, pin) : null,
  };
}

/** How far over the budget a rent is: 0 when it's within it, or with no budget. */
export function overBudgetBy(rent: number, maxRent?: number): number {
  return maxRent === undefined ? 0 : Math.max(0, rent - maxRent);
}

/**
 * The positions of the smallest numbers in `values`, to highlight the
 * lowest rent or the nearest place. Nothing stands out when fewer than
 * two places have a number, or when every number is the same, so that
 * gives an empty set. A tie gives every place in it.
 */
export function positionsOfLowest(
  values: readonly (number | null)[],
): Set<number> {
  const numbers = values.filter((value): value is number => value !== null);
  if (numbers.length < 2) return new Set();

  const lowest = Math.min(...numbers);
  if (numbers.every((value) => value === lowest)) return new Set();

  const positions = new Set<number>();
  values.forEach((value, position) => {
    if (value === lowest) positions.add(position);
  });
  return positions;
}

/** One cell of the table: what one place has on one row. */
export type CompareCell =
  | {
      kind: "rent";
      rent: number;
      /** The lowest rent of the places compared. */
      lowest: boolean;
      /** How far over the renter's budget it is (0 within it). */
      overBudgetBy: number;
    }
  | { kind: "status"; status: ListingStatus }
  | { kind: "rooms"; available: number; total: number | null }
  | {
      kind: "distance";
      /** Null when the listing has no pin. */
      km: number | null;
      /** The nearest of the places compared. */
      nearest: boolean;
    }
  | { kind: "text"; text: string | null }
  | { kind: "mark"; has: boolean };

export interface CompareRow {
  /** Unique in the table, e.g. "rent", "feature:CCTV", "rule:Pets Allowed". */
  id: string;
  label: string;
  /** A feature or house rule the renter marked as a must-have. */
  mustHave: boolean;
  /** Every place has the same here: "Only show differences" hides the row. */
  same: boolean;
  /** One per place, in the places' order. */
  cells: CompareCell[];
}

export interface CompareSection {
  id: string;
  title: string;
  rows: CompareRow[];
}

// What a cell shows, to tell whether a row is the same for every place.
// The highlights follow from the value, so they're left out, and a
// distance counts as what the table shows ("450 m").
function cellValue(cell: CompareCell): string {
  switch (cell.kind) {
    case "rent":
      return String(cell.rent);
    case "status":
      return cell.status;
    case "rooms":
      return `${cell.available}/${cell.total ?? ""}`;
    case "distance":
      return cell.km === null ? "" : formatDistance(cell.km);
    case "text":
      return cell.text ?? "";
    case "mark":
      return cell.has ? "yes" : "no";
  }
}

function makeRow(
  id: string,
  label: string,
  cells: CompareCell[],
  mustHave = false,
): CompareRow {
  const values = cells.map(cellValue);
  return {
    id,
    label,
    mustHave,
    same: values.every((value) => value === values[0]),
    cells,
  };
}

// A text column's cell: null (shown as "—") when it's empty.
function textCell(value: string | null | undefined): CompareCell {
  const text = value?.trim();
  return { kind: "text", text: text ? text : null };
}

/**
 * The compare page's table (S3-15.1, #335): one cell per place on each
 * row, in the order `listings` comes in, grouped in sections:
 * - Rent and rooms: rent (the lowest highlighted, and how far over the
 *   budget), status, rooms left, property type, room type, gender policy,
 *   and the distance when a place is set (the nearest highlighted);
 * - one section per feature group of the listing form (FEATURE_CATEGORIES),
 *   one row per option, and an "Other" row for what matches no option;
 * - House rules: the five standard rules, and the notes.
 * Must-have rows are marked, and each row says whether it's the same for
 * every place.
 */
export function buildCompareTable(
  listings: readonly ListingPreview[],
  preferences: ComparePreferences,
): CompareSection[] {
  const facts = listings.map((listing) =>
    listingFacts(listing, preferences.center),
  );
  const lowestRent = positionsOfLowest(
    listings.map((listing) => listing.monthly_rent),
  );
  const nearest = positionsOfLowest(facts.map((fact) => fact.distanceKm));
  const mustHaveFeatures = new Set(preferences.features);
  const mustHaveRules = new Set(preferences.rules);

  const basics: CompareRow[] = [
    makeRow(
      "rent",
      "Monthly rent",
      listings.map((listing, position) => ({
        kind: "rent",
        rent: listing.monthly_rent,
        lowest: lowestRent.has(position),
        overBudgetBy: overBudgetBy(listing.monthly_rent, preferences.maxRent),
      })),
    ),
    makeRow(
      "status",
      "Status",
      listings.map((listing) => ({
        kind: "status",
        status: parseAvailabilityStatus(listing.availability_status),
      })),
    ),
    makeRow(
      "rooms",
      "Rooms left",
      listings.map((listing) => ({
        kind: "rooms",
        available: listing.available_rooms,
        total: listing.total_rooms,
      })),
    ),
    makeRow(
      "property_type",
      "Property type",
      listings.map((listing) => textCell(listing.property_type)),
    ),
    makeRow(
      "room_type",
      "Room type",
      listings.map((listing) => textCell(listing.occupancy_type)),
    ),
    makeRow(
      "gender",
      "Gender policy",
      listings.map((listing) => textCell(listing.allowed_gender)),
    ),
  ];
  if (preferences.center) {
    basics.push(
      makeRow(
        "distance",
        "Distance",
        facts.map((fact, position) => ({
          kind: "distance",
          km: fact.distanceKm,
          nearest: nearest.has(position),
        })),
      ),
    );
  }

  const featureSections: CompareSection[] = FEATURE_CATEGORIES.map(
    (category) => ({
      id: category.id,
      title: category.title,
      rows: category.options.map((option) =>
        makeRow(
          `feature:${option}`,
          option,
          facts.map((fact) => ({
            kind: "mark",
            has: fact.features.has(option),
          })),
          mustHaveFeatures.has(option),
        ),
      ),
    }),
  );

  const otherFeatures: CompareSection = {
    id: "other_features",
    title: "Other features",
    rows: [
      makeRow(
        "other_features",
        "Other",
        facts.map((fact) => textCell(fact.otherFeatures.join(", "))),
      ),
    ],
  };

  const houseRules: CompareSection = {
    id: "house_rules",
    title: "House rules",
    rows: [
      ...STANDARD_HOUSE_RULES.map((rule) =>
        makeRow(
          `rule:${rule}`,
          rule,
          facts.map((fact) => ({ kind: "mark", has: fact.rules.has(rule) })),
          mustHaveRules.has(rule),
        ),
      ),
      makeRow(
        "rule_notes",
        "Notes",
        facts.map((fact) => textCell(fact.ruleNotes)),
      ),
    ],
  };

  return [
    { id: "basics", title: "Rent and rooms", rows: basics },
    ...featureSections,
    otherFeatures,
    houseRules,
  ];
}
